import { redirect } from "next/navigation"
import { FilesClient } from "./FilesClient"
import { getFiles, type FileRecord } from "@/lib/file-service"
import { getCurrentUser, type CurrentUser } from "@/lib/auth-guard"
import { getAvailableProviders } from "@/lib/storage/providers"
import { DbUnavailable } from "@/components/ui/db-unavailable"
import { DbErrorToast } from "@/components/ui/db-error-toast"

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  let initialFiles: FileRecord[] = []
  let user: CurrentUser | null = null
  let dbError = false

  try {
    user = await getCurrentUser()
    if (user) initialFiles = await getFiles()
  } catch (error) {
    console.error("Error loading files:", error)
    dbError = true
  }

  if (dbError) {
    return (
      <div className="container mx-auto py-6">
        <DbErrorToast />
        <DbUnavailable />
      </div>
    )
  }

  if (!user) redirect("/login")

  return (
    <FilesClient
      initialFiles={initialFiles}
      providers={getAvailableProviders()}
      isAdmin={user.role === "ADMIN"}
    />
  )
}
