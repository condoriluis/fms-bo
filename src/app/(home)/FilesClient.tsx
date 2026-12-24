"use client"

import { Copy, Trash, Search, Plus, Play, LayoutGrid, LayoutList } from "lucide-react"
import { Button, Input, Badge, Checkbox, RadioGroup, RadioGroupItem, Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui"
import { useFilesPage } from "./hooks/useFilesPage"

import { useRef, useState } from "react"
import { EditableName } from "./components/EditableName"
import { RemoveFromQueue, UploadStatus } from "./components/UploadStatus"
import { FileTable } from "./components/FileTable"
import { FileGrid } from "./components/FileGrid"
import { FilePreviewDialog } from "./components/FilePreviewDialog"
import { getFileIcon, isImageFile } from "./utils/fileIcons"
import { formatDate } from "@/lib/format"
import { type FileRecord } from "@/lib/file-service"
import { type UploadFile } from "@/lib/constants/typeFile"
import { ACCEPT, canonicalMime } from "@/lib/storage/formats"
import { STORAGE_FOLDERS, type ProviderOption, type StorageFolder } from "@/lib/storage/rules"

interface FilesClientProps {
  initialFiles: FileRecord[]
  providers: ProviderOption[]
  /** Rol comprobado en el servidor al cargar la página */
  isAdmin: boolean
}

export function FilesClient({ initialFiles, providers, isAdmin }: FilesClientProps) {
  const canUpload = isAdmin && providers.length > 0
  const fileInput = useRef<HTMLInputElement>(null)

  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list')
  const [previewFile, setPreviewFile] = useState<UploadFile | null>(null)

  const getFolderInfo = (folderName: string) => {
    const info = {
      'Server': {
        title: 'Almacenamiento Server',
        description: 'Almacenamiento local del servidor',
        formats: 'Imágenes, audio, PDF, ZIP y TXT (no videos)'
      },
      'AWS S3': {
        title: 'Amazon S3',
        description: 'Almacenamiento universal en la nube',
        formats: 'Imágenes, videos, audio, PDF, ZIP y TXT (máx 2 GB)'
      },
      'Cloudinary': {
        title: 'Cloudinary CDN',
        description: 'Optimizado para multimedia',
        formats: 'Imágenes, videos, audio, PDF, ZIP y TXT (máx 100 MB)'
      },
      'Mailchimp': {
        title: 'Mailchimp',
        description: 'Solo archivos de marketing',
        formats: 'Imágenes, audio, PDF, TXT y ZIP (no videos)'
      },
      'Vimeo': {
        title: 'Vimeo',
        description: 'Plataforma de video (requiere token con permisos de subida)',
        formats: 'MP4, MOV, AVI, MKV, WebM, WMV (solo videos)'
      }
    }
    return info[folderName as keyof typeof info]
  }

  const {
    files, queue, displayedFiles, readyCount,
    totalCount, filteredCount, shownCount, showMore,
    search, setSearch,
    filterBy, setFilterBy,
    sortBy, setSortBy,
    folder, setFolder,
    folderFilters, toggleFolder,
    isDragging, setIsDragging,
    uploading,
    handleCopy, handleAddFiles, handleUpload, handleRemoveQueued, handleRename, handleDelete,
  } = useFilesPage(initialFiles, providers)

  const fileTypes = [...new Set(files.map((f) => canonicalMime(f.type_file)).filter(Boolean))].sort()

  return (
    <main className="container mx-auto py-6 space-y-6">
      <div className="rounded-lg shadow-md border-1 dark:bg-neutral-900">
        <div className="p-4 space-y-4">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-2 w-full md:w-1/2">
              <Input
                placeholder="Search Files"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="flex-1"
              />
              <Button variant="outline" className="px-3 py-2">
                <Search className="w-4 h-4" />
              </Button>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {canUpload && (
                <Button
                  className="bg-green-600 hover:bg-green-700 dark:bg-green-50 dark:hover:bg-green-600 dark:hover:text-white"
                  onClick={() => fileInput.current?.click()}
                >
                  <Plus className="w-4 h-4 mr-2" /> Add Files
                </Button>
              )}
              {canUpload && (
                <Button
                  className="bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-800 dark:hover:text-white"
                  onClick={handleUpload}
                  disabled={uploading || readyCount === 0}
                >
                  <Play className="w-4 h-4" /> {uploading ? 'Subiendo...' : 'Start Up'}
                </Button>
              )}
            </div>
          </div>

          <input
            type="file"
            multiple
            ref={fileInput}
            accept={ACCEPT}
            id="file-input"
            onChange={(e) => {
              handleAddFiles(Array.from(e.target.files ?? []))
              e.target.value = ''
            }}
            className="hidden"
          />

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4 flex-wrap">
              {queue.length > 0 ? (
                <TooltipProvider>
                  <RadioGroup
                    value={folder}
                    disabled={uploading}
                    onValueChange={(value: StorageFolder) =>
                      setFolder(value)
                    }
                    className="flex flex-wrap gap-2 sm:gap-4"
                  >
                    {providers.map(({ name: f }) => (
                      <Tooltip key={f}>
                        <TooltipTrigger asChild>
                          <label className="flex items-center gap-1 cursor-pointer">
                            <RadioGroupItem value={f} className="w-4 h-4 sm:w-5 sm:h-5" />
                            <span className="text-sm">{f}</span>
                          </label>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" className="max-w-xs">
                          <div className="space-y-1">
                            <p className="font-semibold text-sm">{getFolderInfo(f).title}</p>
                            <p className="text-xs text-muted-foreground">{getFolderInfo(f).description}</p>
                            <p className="text-xs mt-2">
                              <span className="font-medium">Formatos:</span> {getFolderInfo(f).formats}
                            </p>
                          </div>
                        </TooltipContent>
                      </Tooltip>
                    ))}
                  </RadioGroup>
                </TooltipProvider>
              ) : (
                <TooltipProvider>
                  {STORAGE_FOLDERS.map(f => (
                    <Tooltip key={f}>
                      <TooltipTrigger asChild>
                        <label className="flex items-center gap-1 cursor-pointer">
                          <Checkbox
                            checked={folderFilters[f]}
                            onCheckedChange={(checked) =>
                              toggleFolder(f, checked === true)
                            }
                            className="w-6 h-6"
                          />
                          <span className="text-sm">{f}</span>
                        </label>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" className="max-w-xs">
                        <div className="space-y-1">
                          <p className="font-semibold text-sm">{getFolderInfo(f).title}</p>
                          <p className="text-xs text-muted-foreground">{getFolderInfo(f).description}</p>
                          <p className="text-xs mt-2">
                            <span className="font-medium">Formatos:</span> {getFolderInfo(f).formats}
                          </p>
                        </div>
                      </TooltipContent>
                    </Tooltip>
                  ))}
                </TooltipProvider>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex flex-col select-none mr-1">
                <span className="text-[10px] uppercase tracking-widest font-semibold text-muted-foreground/50 leading-none mb-0.5">Total</span>
                <div className="flex items-baseline gap-1">
                  <span className="text-xl font-black font-mono tabular-nums text-foreground leading-none">{totalCount}</span>
                  {filteredCount !== totalCount && (
                    <span className="text-[11px] text-muted-foreground" aria-live="polite">· <span className="font-bold text-blue-600 dark:text-blue-400">{filteredCount}</span></span>
                  )}
                </div>
              </div>
              <div className="w-px h-8 bg-border mx-1" />
              <div className="relative">
                <select
                  className="h-9 w-[150px] appearance-none rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                  value={filterBy}
                  onChange={(e) => setFilterBy(e.target.value)}
                >
                  <option value="all">Filter By</option>
                  <option value="all">All</option>
                  {fileTypes.map(type => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative">
                <select
                  className="h-9 w-[150px] appearance-none rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                >
                  <option value="newest">Sort By</option>
                  <option value="newest">Newest First</option>
                  <option value="oldest">Oldest First</option>
                  <option value="largest">Largest First</option>
                  <option value="smallest">Smallest First</option>
                  <option value="a-z">A-Z</option>
                  <option value="z-a">Z-A</option>
                </select>
              </div>

              <div className="flex items-center rounded-md border border-input bg-background p-1 h-9">
                <Button
                  variant={viewMode === 'list' ? 'secondary' : 'ghost'}
                  size="icon"
                  className="h-7 w-7 rounded-sm"
                  onClick={() => setViewMode('list')}
                >
                  <LayoutList className="h-4 w-4" />
                </Button>
                <Button
                  variant={viewMode === 'grid' ? 'secondary' : 'ghost'}
                  size="icon"
                  className="h-7 w-7 rounded-sm"
                  onClick={() => setViewMode('grid')}
                >
                  <LayoutGrid className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>

          {isAdmin && !canUpload && (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
              No hay ningún almacenamiento configurado. Añade las credenciales de un proveedor para poder subir archivos.
            </p>
          )}

          {canUpload && (
            <div
              className={`border-2 border-dashed rounded-lg p-10 text-center ${isDragging ? 'border-blue-500 bg-blue-500 hover:border-blue-400 hover:bg-blue-50 dark:hover:border-blue-400 dark:hover:bg-blue-900' : 'border-gray-300 bg-white dark:bg-neutral-900'}`}
              onDragOver={(e) => {
                e.preventDefault()
                setIsDragging(true)
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault()
                setIsDragging(false)
                handleAddFiles(Array.from(e.dataTransfer.files))
              }}
            >
              <span className={`text-gray-600 dark:text-gray-300 text-lg font-medium`}>
                {isDragging ? '¡Suelta los archivos para subir!' : 'Arrastra los archivos aquí'}
              </span>
            </div>
          )}

          <div className={`grid grid-cols-1 gap-4 md:hidden ${viewMode === 'grid' ? 'hidden' : ''}`}>
            {displayedFiles.length === 0 ? (
              <div className="text-center py-10 text-muted-foreground italic bg-muted/30 rounded-lg border border-dashed">
                No hay archivos disponibles en este momento.
              </div>
            ) : (
              displayedFiles.map(file => (
                <div key={file.id_temp ?? file.id_file} className="bg-card text-card-foreground p-4 rounded-lg border shadow-sm flex flex-col gap-4">
                  <div className="flex gap-4">
                    <div className="flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => file.url_file && setPreviewFile(file)}
                        className="cursor-pointer hover:opacity-80 transition-opacity"
                      >
                        {isImageFile(file.extension_file) ? (
                          <img
                            src={file.preview}
                            alt={file.name_file}
                            className="w-20 h-20 object-cover rounded-md border bg-muted"
                          />
                        ) : (
                          getFileIcon(file.extension_file, 'sm')
                        )}
                      </button>
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col gap-2">
                      <div className="flex gap-2">
                        <EditableName
                          name={file.name_file}
                          canEdit={isAdmin && file.status !== 'uploading'}
                          onSave={(name) => handleRename(file, name)}
                        />
                      </div>
                      <div className="flex flex-wrap gap-2 items-center text-xs text-muted-foreground">
                        <Badge variant="secondary" className="h-5 px-1.5">{file.extension_file}</Badge>
                        <span>{file.size_file_display}</span>
                        <span>•</span>
                        <span>{formatDate(file.date_updated_file)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-xs">{file.name_folder_file}</Badge>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t gap-3">
                    <div className="flex-1 min-w-0 text-sm">
                      {file.id_temp ? (
                        <UploadStatus file={file} />
                      ) : file.url_file ? (
                        <a
                          href={file.url_file}
                          target="_blank"
                          rel="noreferrer"
                          className="text-primary hover:underline truncate block text-xs"
                        >
                          {file.url_file}
                        </a>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-1">
                      {file.id_temp ? (
                        <RemoveFromQueue file={file} onRemove={handleRemoveQueued} />
                      ) : (
                        <>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8"
                            onClick={() => handleCopy(file.url_file)}
                          >
                            <Copy className="w-4 h-4" />
                          </Button>

                          {isAdmin && (
                            <Dialog>
                              <DialogTrigger asChild>
                                <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10">
                                  <Trash className="w-4 h-4" />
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
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div>
            {viewMode === 'list' ? (
              <FileTable
                displayedFiles={displayedFiles}
                canEdit={isAdmin}
                onRename={handleRename}
                onRemoveQueued={handleRemoveQueued}
                handleCopy={handleCopy}
                handleDelete={handleDelete}
              />
            ) : (
              <FileGrid
                displayedFiles={displayedFiles}
                canEdit={isAdmin}
                onRename={handleRename}
                onRemoveQueued={handleRemoveQueued}
                handleCopy={handleCopy}
                handleDelete={handleDelete}
              />
            )}
          </div>

          {shownCount < filteredCount && (
            <div className="flex flex-col items-center gap-2 mt-4">
              <p className="text-xs text-muted-foreground">Mostrando {shownCount} de {filteredCount}</p>
              <Button
                variant="default"
                onClick={showMore}
                className="hover:bg-gray-400 cursor-pointer"
              >
                Mostrar más archivos
              </Button>
            </div>
          )}
        </div>
      </div>

      <FilePreviewDialog
        file={previewFile}
        open={!!previewFile}
        onOpenChange={(open) => { if (!open) setPreviewFile(null) }}
      />
    </main>
  )
}
