import imageCompression from 'browser-image-compression';

export interface CompressionOptions {
  maxSizeMB?: number;
  maxWidthOrHeight?: number;
  useWebWorker?: boolean;
}

const DEFAULT_OPTIONS: CompressionOptions = {
  maxSizeMB: 1,
  maxWidthOrHeight: 1920,
  useWebWorker: true,
};

/**
 * Compresse un fichier image côté client.
 * @param file Le fichier image original
 * @param options Options de compression
 * @returns Le fichier compressé
 */
export async function compressImage(
  file: File,
  options: CompressionOptions = {}
): Promise<File> {
  // On ne compresse que si c'est une image
  if (!file.type.startsWith('image/')) {
    return file;
  }

  const finalOptions = { ...DEFAULT_OPTIONS, ...options };

  try {
    const compressedFile = await imageCompression(file, finalOptions);
    
    // Si pour une raison quelconque le fichier compressé est plus gros (rare mais possible),
    // on retourne l'original
    if (compressedFile.size > file.size) {
      return file;
    }

    // On s'assure de garder le même nom de fichier
    return new File([compressedFile], file.name, {
      type: file.type,
      lastModified: Date.now(),
    });
  } catch (error) {
    console.error('Erreur lors de la compression de l\'image:', error);
    // En cas d'erreur, on retourne le fichier original pour ne pas bloquer l'upload
    return file;
  }
}

/**
 * Compresse une liste de fichiers images.
 * @param files Liste de fichiers
 * @param options Options de compression
 * @returns Liste de fichiers (certains compressés, d'autres non)
 */
export async function compressImages(
  files: File[],
  options: CompressionOptions = {}
): Promise<File[]> {
  return Promise.all(files.map(file => compressImage(file, options)));
}
