-- La base de datos de producción es anterior a las migraciones y usa otros tipos
ALTER TABLE files
  ALTER id_file TYPE BIGINT,
  ALTER size_file TYPE TEXT USING size_file::text,
  ALTER id_mailchimp TYPE TEXT USING id_mailchimp::text,
  ALTER date_created_file TYPE TIMESTAMPTZ(3),
  ALTER date_updated_file TYPE TIMESTAMPTZ(3);
