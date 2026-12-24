-- AlterTable
ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'USER';

-- CreateTable
CREATE TABLE "login_attempts" (
    "key" VARCHAR(64) NOT NULL,
    "count" INTEGER NOT NULL,
    "window_start" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "login_attempts_pkey" PRIMARY KEY ("key")
);


-- La app accede como propietaria; así la API pública de Supabase no expone la tabla
ALTER TABLE "login_attempts" ENABLE ROW LEVEL SECURITY;
