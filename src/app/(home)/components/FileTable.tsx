import { useState } from 'react';
import { Copy, Trash } from 'lucide-react';
import { Button, Badge, Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui';
import { getFileIcon, isImageFile } from '../utils/fileIcons';
import { EditableName } from './EditableName';
import { RemoveFromQueue, UploadStatus } from './UploadStatus';
import { FilePreviewDialog } from './FilePreviewDialog';
import { formatDateTime } from '@/lib/format';
import type { UploadFile } from '@/lib/constants/typeFile';

interface FileTableProps {
    displayedFiles: UploadFile[];
    canEdit: boolean;
    onRename: (file: UploadFile, name: string) => Promise<boolean>;
    onRemoveQueued: (file: UploadFile) => void;
    handleCopy: (link: string) => void;
    handleDelete: (file: UploadFile) => void;
}

export function FileTable({
    displayedFiles,
    canEdit,
    onRename,
    onRemoveQueued,
    handleCopy,
    handleDelete
}: FileTableProps) {
    const [previewFile, setPreviewFile] = useState<UploadFile | null>(null);

    return (
        <div className="hidden md:block overflow-x-auto rounded-lg border-1 bg-white dark:bg-neutral-900">
            <table className="min-w-full table-auto border-collapse">
                <thead className="border-b">
                    <tr>
                        <th className="px-4 py-2 text-left text-muted-foreground text-sm w-10">#</th>
                        <th className="px-4 py-2 text-left">Preview</th>
                        <th className="px-4 py-2 text-left">Name</th>
                        <th className="px-4 py-2 text-left">Size</th>
                        <th className="px-4 py-2 text-left">Folder</th>
                        <th className="px-4 py-2 text-left">Link</th>
                        <th className="px-4 py-2 text-left">Modified</th>
                        <th className="px-4 py-2 text-left">Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {displayedFiles.length === 0 ? (
                        <tr>
                            <td colSpan={8} className="text-center py-6 text-gray-500 italic">
                                No hay archivos disponibles en este momento.
                            </td>
                        </tr>
                    ) : (
                        displayedFiles.map((file, index) => (
                            <tr key={file.id_temp ?? file.id_file}>
                                <td className="px-4 py-2 text-sm font-mono text-muted-foreground text-center w-10">
                                    {index + 1}
                                </td>
                                <td className="px-4 py-2">
                                    <div className="flex items-center gap-3">
                                        <button
                                            type="button"
                                            onClick={() => file.url_file && setPreviewFile(file)}
                                            className="group flex-shrink-0 flex items-center justify-center w-24 h-24 rounded-lg border border-gray-200 dark:border-neutral-700 shadow-sm bg-muted overflow-hidden cursor-pointer hover:ring-2 hover:ring-primary/50 transition-all"
                                        >
                                            {isImageFile(file.extension_file) ? (
                                                <img
                                                    src={file.preview}
                                                    alt={file.name_file}
                                                    className="w-full h-full object-cover rounded-lg transition-transform duration-300 group-hover:scale-110"
                                                />
                                            ) : file.thumbnail_vimeo_file ? (
                                                <img
                                                    src={file.thumbnail_vimeo_file}
                                                    alt={file.name_file}
                                                    className="w-full h-full object-cover rounded-lg transition-transform duration-300 group-hover:scale-110"
                                                />
                                            ) : (
                                                <div className="transition-transform duration-300 group-hover:scale-110">
                                                    {getFileIcon(file.extension_file, 'md')}
                                                </div>
                                            )}
                                        </button>
                                    </div>
                                </td>
                                <td className="px-4 py-2">
                                    <div className="flex flex-1 gap-1 min-w-0">
                                        <EditableName
                                    name={file.name_file}
                                    canEdit={canEdit && file.status !== 'uploading'}
                                    onSave={(name) => onRename(file, name)}
                                    className="font-medium"
                                />
                                        <Button
                                            type="button"
                                            variant="outline"
                                            className="flex-shrink-0 px-2 py-1 text-gray-400 text-sm md:text-base"
                                        >
                                            {file.extension_file}
                                        </Button>
                                    </div>
                                </td>

                                <td className="px-4 py-2">{file.size_file_display}</td>
                                <td className="px-4 py-2"><Badge>{file.name_folder_file}</Badge></td>

                                <td className="px-4 py-2">
                                    {file.id_temp ? (
                                        <UploadStatus file={file} />
                                    ) : file.url_file ? (
                                        <a
                                            href={file.url_file}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="text-blue-600 hover:underline truncate max-w-[200px] block"
                                            title={file.url_file}
                                        >
                                            {file.url_file.length > 30 ? file.url_file.slice(0, 30) + "..." : file.url_file}
                                        </a>
                                    ) : null}
                                </td>

                                <td className="px-4 py-2">
                                    {formatDateTime(file.date_updated_file)}
                                </td>

                                <td className="px-2 py-4 flex">

                                    {file.id_temp ? (
                                        <div className="mt-4"><RemoveFromQueue file={file} onRemove={onRemoveQueued} /></div>
                                    ) : (
                                        <>
                                            <Button
                                                size="icon"
                                                variant="secondary"
                                                onClick={() => handleCopy(file.url_file)}
                                                className="mr-2 mt-4 h-8 w-8 rounded-full cursor-pointer"
                                            >
                                                <Copy className="w-4 h-4" />
                                            </Button>

                                            {canEdit && (
                                                <Dialog>
                                                    <DialogTrigger asChild>
                                                        <Button
                                                            size="icon"
                                                            variant="secondary"
                                                            className="mt-4 h-8 w-8 rounded-full cursor-pointer"
                                                        >
                                                            <Trash className="w-4 h-4 text-destructive" />
                                                        </Button>
                                                    </DialogTrigger>

                                                    <DialogContent>
                                                        <DialogHeader>
                                                            <DialogTitle>¿Eliminar archivo?</DialogTitle>
                                                            <DialogDescription>
                                                                Esta acción eliminará el archivo de {file.name_folder_file} y no se podrá recuperar.
                                                            </DialogDescription>
                                                        </DialogHeader>
                                                        <DialogFooter>
                                                            <DialogClose asChild>
                                                                <Button variant="outline">Cancelar</Button>
                                                            </DialogClose>
                                                            <Button
                                                                variant="destructive"
                                                                onClick={() => handleDelete(file)}
                                                            >
                                                                Eliminar
                                                            </Button>
                                                        </DialogFooter>
                                                    </DialogContent>
                                                </Dialog>
                                            )}
                                        </>
                                    )}
                                </td>

                            </tr>
                        ))
                    )}
                </tbody>

            </table>

            <FilePreviewDialog
                file={previewFile}
                open={!!previewFile}
                onOpenChange={(open) => { if (!open) setPreviewFile(null); }}
            />
        </div>
    );
}
