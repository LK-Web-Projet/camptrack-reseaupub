import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface Node {
  id_campagne: string;
  id_campagne_parent: string | null;
  date_creation: Date;
  numero_campagne: string | null;
  children: Node[];
}

function numeroRacine(numero: string): string {
  return numero.replace(/-R\d+$/, '');
}

function flatten(node: Node, acc: Node[] = []): Node[] {
  for (const c of node.children) {
    acc.push(c);
    flatten(c, acc);
  }
  return acc;
}

async function main() {
  const apply = process.argv.includes('--apply');

  const rows = await prisma.campagne.findMany({
    select: { id_campagne: true, id_campagne_parent: true, date_creation: true, numero_campagne: true },
    orderBy: { date_creation: 'asc' },
  });

  const byId = new Map<string, Node>();
  rows.forEach((r) => byId.set(r.id_campagne, { ...r, children: [] }));

  const roots: Node[] = [];
  for (const node of byId.values()) {
    const parent = node.id_campagne_parent ? byId.get(node.id_campagne_parent) : undefined;
    if (parent) {
      parent.children.push(node);
    } else {
      // Racine véritable, ou parent manquant (orphelin) traité comme racine par sécurité.
      roots.push(node);
    }
  }
  roots.sort((a, b) => a.date_creation.getTime() - b.date_creation.getTime());

  const updates: Array<{ id: string; numero: string }> = [];

  // 1. Numéros de racine — ne jamais toucher une racine déjà numérotée (ex: campagne créée en live
  //    via l'app depuis le déploiement de cette fonctionnalité) ; combler les trous pour les autres,
  //    dans l'ordre chronologique, en poursuivant la séquence de chaque année après le max déjà utilisé.
  const dernierSeqParAnnee = new Map<number, number>();
  for (const root of roots) {
    const annee = root.date_creation.getFullYear();
    if (root.numero_campagne) {
      const m = root.numero_campagne.match(/^RP-CAMP-(\d{4})-(\d{4})$/);
      if (m) {
        const y = parseInt(m[1], 10);
        const seq = parseInt(m[2], 10);
        dernierSeqParAnnee.set(y, Math.max(dernierSeqParAnnee.get(y) ?? 0, seq));
      }
      continue;
    }
    const next = (dernierSeqParAnnee.get(annee) ?? 0) + 1;
    dernierSeqParAnnee.set(annee, next);
    const numero = `RP-CAMP-${annee}-${String(next).padStart(4, '0')}`;
    root.numero_campagne = numero;
    updates.push({ id: root.id_campagne, numero });
  }

  // 2. Numéros de renouvellement — par racine, combler les trous dans l'ordre chronologique des
  //    descendants (peu importe la profondeur), sans jamais renuméroter un descendant déjà numéroté.
  for (const root of roots) {
    if (!root.numero_campagne) continue; // ne devrait plus arriver après l'étape 1
    const racine = numeroRacine(root.numero_campagne);
    const descendants = flatten(root).sort((a, b) => a.date_creation.getTime() - b.date_creation.getTime());

    let maxR = 0;
    for (const d of descendants) {
      if (d.numero_campagne) {
        const m = d.numero_campagne.match(/-R(\d+)$/);
        if (m) maxR = Math.max(maxR, parseInt(m[1], 10));
      }
    }
    for (const d of descendants) {
      if (d.numero_campagne) continue;
      maxR += 1;
      const numero = `${racine}-R${maxR}`;
      d.numero_campagne = numero;
      updates.push({ id: d.id_campagne, numero });
    }
  }

  console.log(`${updates.length} campagne(s) à numéroter sur ${rows.length} au total.`);
  for (const u of updates) {
    console.log(`  ${u.id} -> ${u.numero}`);
  }

  if (!apply) {
    console.log('\nDry-run (aucune écriture en base). Relancer avec --apply pour appliquer.');
    return;
  }

  for (const u of updates) {
    await prisma.campagne.update({ where: { id_campagne: u.id }, data: { numero_campagne: u.numero } });
  }
  console.log('\nTerminé.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
