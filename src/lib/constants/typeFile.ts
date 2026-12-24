export type UploadStatus = 'queued' | 'uploading' | 'error';

export type UploadFile = {
  id_file: number;
  /** Identificador de los archivos que aún no están en la BD. */
  id_temp?: string;
  name_file: string;
  name_folder_file: string;
  extension_file: string;
  type_file: string;
  size_file: number;
  url_file: string;
  thumbnail_vimeo_file?: string | null;
  id_mailchimp?: number;
  date_updated_file: Date | string;
  size_file_display?: string;
  preview?: string;

  // Solo para archivos en cola
  __originalFile?: File;
  status?: UploadStatus;
  progress?: number;
  error?: string;
};

export type QueuedFile = UploadFile & { id_temp: string; __originalFile: File; status: UploadStatus };
