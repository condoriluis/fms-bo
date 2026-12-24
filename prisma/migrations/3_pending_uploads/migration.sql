-- CreateTable
CREATE TABLE "pending_uploads" (
    "id" SERIAL NOT NULL,
    "name_folder_file" VARCHAR(20) NOT NULL,
    "url_file" TEXT NOT NULL,
    "match_key" TEXT NOT NULL,
    "id_mailchimp" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pending_uploads_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pending_uploads_created_at_idx" ON "pending_uploads"("created_at");

-- La app accede como propietaria; así la API pública de Supabase no expone la tabla
ALTER TABLE "pending_uploads" ENABLE ROW LEVEL SECURITY;
