import { spawn, exec } from 'child_process';
import fs from 'fs';
import path from 'path';
import util from 'util';
import dotenv from 'dotenv';

dotenv.config();

const execAsync = util.promisify(exec);

async function backupDatabase() {
    console.log('Starting database backup...');

    const databaseUrl = process.env.DATABASE_URL;
    const directUrl = process.env.DIRECT_URL;

    if (!databaseUrl && !directUrl) {
        console.error('Error: Neither DATABASE_URL nor DIRECT_URL environment variable is defined.');
        process.exit(1);
    }

    // Ensure backups directory exists
    const backupDir = path.join(process.cwd(), 'backups');
    if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `backup-${timestamp}.sql`;
    const filepath = path.join(backupDir, filename);

    // Default pg_dump command base
    const pgDumpPath = process.platform === 'win32' 
      ? `"C:\\Program Files\\PostgreSQL\\18\\pgAdmin 4\\runtime\\pg_dump.exe"`
      : 'pg_dump';

    // If using Prisma Postgres, we must tunnel the connection for pg_dump to work reliably
    if (databaseUrl && databaseUrl.startsWith('prisma+postgres://')) {
        console.log('Prisma Postgres detected. Establishing secure tunnel via @prisma/ppg-tunnel...');
        
        const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
        const tunnel = spawn(npxCmd, ['-y', '@prisma/ppg-tunnel@latest', '--host', '127.0.0.1', '--port', '0'], {
            shell: true,
            env: { ...process.env } // Pass env so it can inherently read DATABASE_URL
        });

        let boundPort: string | null = null;
        let backupCompleted = false;

        tunnel.stdout.on('data', async (data) => {
            const text = data.toString();
            // Parse the dynamically allocated port
            const match = text.match(/listening on .*?:(\d+)/);
            
            if (match && !boundPort) {
                boundPort = match[1];
                try {
                    let dbName = 'postgres';
                    if (directUrl) {
                        try {
                            const dUrl = new URL(directUrl);
                            dbName = dUrl.pathname.replace(/^\//, '') || 'postgres';
                        } catch(e){}
                    }

                    // Must use sslmode=disable for the local tunnel connection since proxy handles SSL
                    const localUrl = `postgresql://postgres@127.0.0.1:${boundPort}/${dbName}?sslmode=disable`;
                    
                    // Prisma Postgres pooler disconnects when querying certain catalog tables like pg_description
                    // We must disable comments, owners and privileges exports.
                    // Also use --column-inserts to avoid COPY command socket drops across proxy tunnels.
                    const command = `${pgDumpPath} "${localUrl}" -f "${filepath}" --no-owner --no-privileges --no-comments --column-inserts --inserts`;

                    console.log(`Executing: pg_dump to ${filename}...`);
                    const { stderr } = await execAsync(command);

                    if (stderr) console.log('pg_dump info:', stderr);
                    console.log(`Backup completed successfully!`);
                    console.log(`File saved to: ${filepath}`);
                    backupCompleted = true;
                } catch (error: any) {
                    console.error('Backup failed:', error.message || error);
                    if (fs.existsSync(filepath)) try { fs.unlinkSync(filepath); } catch(e){}
                } finally {
                    tunnel.kill();
                    process.exit(backupCompleted ? 0 : 1);
                }
            }
        });

        tunnel.stderr.on('data', (data) => {
            const text = data.toString().trim();
            if (text && !text.includes('deprecated') && !text.includes('Establishing')) {
                // optionally log proxy errors here if debugging is needed
                // console.error(`Tunnel message: ${text}`);
            }
        });

        setTimeout(() => {
            if (!boundPort) {
                console.error('Error: Timeout waiting for tunnel port. Check DATABASE_URL or network connection.');
                tunnel.kill();
                process.exit(1);
            }
        }, 30000);

    } else {
        // Standard traditional database fallback
        const targetUrl = directUrl || databaseUrl;
        
        if (targetUrl?.startsWith('prisma://')) {
            console.error('Error: DATABASE_URL uses Prisma Accelerate format (prisma://).');
            console.error('Please securely set a DIRECT_URL pointing to the real database.');
            process.exit(1);
        }

        try {
            console.log(`Executing: pg_dump directly to ${filename}...`);
            const command = `${pgDumpPath} "${targetUrl}" -f "${filepath}"`;
            
            const { stderr } = await execAsync(command);
            if (stderr) console.log('pg_dump info:', stderr);
            
            console.log(`Backup completed successfully!`);
            console.log(`File saved to: ${filepath}`);
        } catch (error: any) {
            console.error('Backup failed:', error.message || error);
            if (fs.existsSync(filepath)) try { fs.unlinkSync(filepath); } catch(e){}
            process.exit(1);
        }
    }
}

backupDatabase();
