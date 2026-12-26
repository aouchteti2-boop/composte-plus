-- COMPOSTE PLUS : schéma initial (PostgreSQL 16)

-- ---------- Rôles et permissions ----------
CREATE TABLE roles (
  code  text PRIMARY KEY,
  label text NOT NULL
);
CREATE TABLE permissions (
  code  text PRIMARY KEY,
  label text NOT NULL
);
CREATE TABLE role_permissions (
  role_code       text NOT NULL REFERENCES roles(code) ON DELETE CASCADE,
  permission_code text NOT NULL REFERENCES permissions(code) ON DELETE CASCADE,
  PRIMARY KEY (role_code, permission_code)
);

-- ---------- Organisations et utilisateurs ----------
CREATE TABLE organizations (
  id                 integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name               text NOT NULL CHECK (length(trim(name)) >= 2),
  type               text NOT NULL CHECK (type IN ('PRODUCTEUR','COLLECTE','PARTENAIRE')),
  email              text,
  phone              text,
  address            text,
  responsible_person text,
  is_active          boolean NOT NULL DEFAULT true,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id              integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  full_name       text NOT NULL CHECK (length(trim(full_name)) >= 2),
  email           text NOT NULL,
  phone           text NOT NULL,
  password_hash   text NOT NULL,
  role_code       text NOT NULL REFERENCES roles(code),
  user_type       text NOT NULL CHECK (user_type IN ('CITOYEN','MENAGE','RESTAURANT','CAFE','MARCHE','COMMERCE','ECOLE','INSTITUTION','AGRICULTEUR','PROFESSIONNEL')),
  address         text NOT NULL,
  organization_id integer REFERENCES organizations(id) ON DELETE SET NULL,
  is_active       boolean NOT NULL DEFAULT true,
  is_demo         boolean NOT NULL DEFAULT false,
  last_login_at   timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_uq ON users (lower(email));
CREATE INDEX users_role_idx ON users (role_code, is_active);

CREATE TABLE sessions (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  client     text NOT NULL CHECK (client IN ('web','mobile')),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

CREATE TABLE password_resets (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash  text NOT NULL,
  attempts   integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX password_resets_user_idx ON password_resets (user_id, created_at DESC);

-- ---------- Déchets ----------
CREATE TABLE waste_categories (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  label       text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  guidance    text NOT NULL DEFAULT '',
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE waste_declarations (
  id               integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id          integer NOT NULL REFERENCES users(id),
  category_id      integer NOT NULL REFERENCES waste_categories(id),
  estimated_kg     numeric(10,2) NOT NULL CHECK (estimated_kg > 0 AND estimated_kg <= 50000),
  description      text NOT NULL DEFAULT '',
  address          text NOT NULL,
  preferred_date   date NOT NULL,
  extra_info       text NOT NULL DEFAULT '',
  status           text NOT NULL DEFAULT 'SOUMISE' CHECK (status IN ('SOUMISE','VALIDEE','REJETEE','EN_COLLECTE','COLLECTEE','ANNULEE')),
  reviewed_by      integer REFERENCES users(id),
  reviewed_at      timestamptz,
  rejection_reason text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'REJETEE' OR rejection_reason IS NOT NULL)
);
CREATE INDEX declarations_user_idx ON waste_declarations (user_id, created_at DESC);
CREATE INDEX declarations_status_idx ON waste_declarations (status);
CREATE INDEX declarations_created_idx ON waste_declarations (created_at);
CREATE INDEX declarations_category_idx ON waste_declarations (category_id);

CREATE TABLE declaration_photos (
  declaration_id integer PRIMARY KEY REFERENCES waste_declarations(id) ON DELETE CASCADE,
  mime           text NOT NULL CHECK (mime IN ('image/jpeg','image/png','image/webp')),
  data           bytea NOT NULL CHECK (octet_length(data) <= 5242880),
  created_at     timestamptz NOT NULL DEFAULT now()
);

-- ---------- Centres de compostage ----------
CREATE TABLE composting_centres (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        text NOT NULL UNIQUE,
  address     text NOT NULL,
  email       text,
  phone       text,
  manager_id  integer REFERENCES users(id) ON DELETE SET NULL,
  capacity_kg numeric(12,2) CHECK (capacity_kg > 0),
  status      text NOT NULL DEFAULT 'ACTIF' CHECK (status IN ('ACTIF','MAINTENANCE','FERME')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX centres_manager_idx ON composting_centres (manager_id);

-- ---------- Collecte ----------
CREATE TABLE collection_requests (
  id             integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  requester_id   integer NOT NULL REFERENCES users(id),
  address        text NOT NULL,
  preferred_date date NOT NULL,
  notes          text NOT NULL DEFAULT '',
  status         text NOT NULL DEFAULT 'EN_ATTENTE' CHECK (status IN ('EN_ATTENTE','ACCEPTEE','PLANIFIEE','EN_COURS','COLLECTEE','ANNULEE','REFUSEE')),
  closing_reason text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX requests_requester_idx ON collection_requests (requester_id, created_at DESC);
CREATE INDEX requests_status_idx ON collection_requests (status);
CREATE INDEX requests_created_idx ON collection_requests (created_at);

CREATE TABLE collection_request_items (
  request_id     integer NOT NULL REFERENCES collection_requests(id) ON DELETE CASCADE,
  declaration_id integer NOT NULL REFERENCES waste_declarations(id),
  is_active      boolean NOT NULL DEFAULT true,
  PRIMARY KEY (request_id, declaration_id)
);
-- Une déclaration ne peut figurer que dans une seule demande active.
CREATE UNIQUE INDEX request_items_active_uq ON collection_request_items (declaration_id) WHERE is_active;

CREATE TABLE collection_assignments (
  id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id   integer NOT NULL REFERENCES collection_requests(id) ON DELETE CASCADE,
  collector_id integer NOT NULL REFERENCES users(id),
  centre_id    integer NOT NULL REFERENCES composting_centres(id),
  scheduled_on date NOT NULL,
  assigned_by  integer NOT NULL REFERENCES users(id),
  is_current   boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX assignments_current_uq ON collection_assignments (request_id) WHERE is_current;
CREATE INDEX assignments_collector_idx ON collection_assignments (collector_id) WHERE is_current;
CREATE INDEX assignments_centre_idx ON collection_assignments (centre_id) WHERE is_current;

CREATE TABLE collection_status_history (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id integer NOT NULL REFERENCES collection_requests(id) ON DELETE CASCADE,
  status     text NOT NULL,
  comment    text NOT NULL DEFAULT '',
  user_id    integer NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX collection_history_idx ON collection_status_history (request_id, id);

-- UNIQUE(request_id) : une collecte ne peut être confirmée qu'une seule fois.
CREATE TABLE collection_confirmations (
  id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id   integer NOT NULL UNIQUE REFERENCES collection_requests(id),
  centre_id    integer NOT NULL REFERENCES composting_centres(id),
  collector_id integer NOT NULL REFERENCES users(id),
  confirmed_by integer NOT NULL REFERENCES users(id),
  collected_on date NOT NULL,
  notes        text NOT NULL DEFAULT '',
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX confirmations_date_idx ON collection_confirmations (collected_on);
CREATE INDEX confirmations_centre_idx ON collection_confirmations (centre_id);

CREATE TABLE collection_confirmation_items (
  id              integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  confirmation_id integer NOT NULL REFERENCES collection_confirmations(id) ON DELETE CASCADE,
  declaration_id  integer NOT NULL UNIQUE REFERENCES waste_declarations(id),
  collected_kg    numeric(10,2) NOT NULL CHECK (collected_kg >= 0)
);
CREATE INDEX confirmation_items_idx ON collection_confirmation_items (confirmation_id);

-- ---------- Lots de compost ----------
CREATE TABLE compost_batches (
  id                   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reference            text NOT NULL UNIQUE,
  centre_id            integer NOT NULL REFERENCES composting_centres(id),
  manager_id           integer NOT NULL REFERENCES users(id),
  created_on           date NOT NULL,
  description          text NOT NULL DEFAULT '',
  notes                text NOT NULL DEFAULT '',
  status               text NOT NULL DEFAULT 'CREE' CHECK (status IN ('CREE','EN_PREPARATION','EN_COMPOSTAGE','EN_MATURATION','TERMINE','ARCHIVE')),
  started_on           date,
  expected_on          date,
  completed_on         date,
  final_kg             numeric(12,2) CHECK (final_kg > 0),
  available_kg         numeric(12,2) CHECK (available_kg >= 0),
  quality_observations text,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  -- Un lot terminé possède obligatoirement une date et une masse finale, et inversement.
  CHECK ((status IN ('TERMINE','ARCHIVE')) = (completed_on IS NOT NULL AND final_kg IS NOT NULL AND available_kg IS NOT NULL)),
  CHECK (available_kg <= final_kg),
  CHECK (completed_on >= created_on)
);
CREATE INDEX batches_centre_idx ON compost_batches (centre_id, status);
CREATE INDEX batches_completed_idx ON compost_batches (completed_on);
COMMENT ON COLUMN compost_batches.available_kg IS 'Quantité mise à disposition à la clôture. Stock restant = available_kg - somme des distributions.';

CREATE TABLE batch_inputs (
  id                   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  batch_id             integer NOT NULL REFERENCES compost_batches(id),
  confirmation_item_id integer NOT NULL REFERENCES collection_confirmation_items(id),
  quantity_kg          numeric(10,2) NOT NULL CHECK (quantity_kg > 0),
  added_by             integer NOT NULL REFERENCES users(id),
  created_at           timestamptz NOT NULL DEFAULT now(),
  UNIQUE (batch_id, confirmation_item_id)
);
CREATE INDEX batch_inputs_item_idx ON batch_inputs (confirmation_item_id);

CREATE TABLE batch_monitoring (
  id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  batch_id     integer NOT NULL REFERENCES compost_batches(id),
  monitored_on date NOT NULL,
  status       text NOT NULL,
  observations text NOT NULL DEFAULT '',
  actions      text NOT NULL DEFAULT '',
  user_id      integer NOT NULL REFERENCES users(id),
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX monitoring_batch_idx ON batch_monitoring (batch_id, monitored_on, id);

-- ---------- Distribution ----------
CREATE TABLE beneficiaries (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name       text NOT NULL CHECK (length(trim(name)) >= 2),
  type       text NOT NULL CHECK (type IN ('AGRICULTEUR','ASSOCIATION','COLLECTIVITE','PARTICULIER','AUTRE')),
  phone      text,
  email      text,
  address    text,
  user_id    integer UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  is_active  boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE compost_distributions (
  id             integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  batch_id       integer NOT NULL REFERENCES compost_batches(id),
  beneficiary_id integer NOT NULL REFERENCES beneficiaries(id),
  quantity_kg    numeric(12,2) NOT NULL CHECK (quantity_kg > 0),
  distributed_on date NOT NULL,
  notes          text NOT NULL DEFAULT '',
  recorded_by    integer NOT NULL REFERENCES users(id),
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX distributions_batch_idx ON compost_distributions (batch_id);
CREATE INDEX distributions_beneficiary_idx ON compost_distributions (beneficiary_id);
CREATE INDEX distributions_date_idx ON compost_distributions (distributed_on);

-- ---------- Contenu, notifications, journal ----------
CREATE TABLE articles (
  id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title        text NOT NULL,
  section      text NOT NULL CHECK (section IN ('DEFINITION','COMPOSTABLES','TRI','PRINCIPES','BONNES_PRATIQUES','ERREURS','BENEFICES')),
  summary      text NOT NULL,
  content      text NOT NULL,
  is_published boolean NOT NULL DEFAULT false,
  author_id    integer REFERENCES users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE article_views (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  article_id integer NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  user_id    integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  viewed_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX article_views_idx ON article_views (article_id, user_id);
CREATE INDEX article_views_date_idx ON article_views (viewed_at);

CREATE TABLE notifications (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        text NOT NULL,
  title       text NOT NULL,
  message     text NOT NULL,
  entity_type text,
  entity_id   integer,
  read_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON notifications (user_id, created_at DESC);

CREATE TABLE activity_logs (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     integer REFERENCES users(id) ON DELETE SET NULL,
  action      text NOT NULL,
  entity_type text NOT NULL,
  entity_id   integer,
  details     jsonb NOT NULL DEFAULT '{}',
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX activity_created_idx ON activity_logs (created_at DESC);
CREATE INDEX activity_user_idx ON activity_logs (user_id, created_at DESC);
CREATE INDEX activity_entity_idx ON activity_logs (entity_type, entity_id);

-- ---------- Garde-fous de stock (deuxième ligne de défense après l'API) ----------
CREATE FUNCTION check_distribution_stock() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE dispo numeric; deja numeric;
BEGIN
  SELECT available_kg INTO dispo FROM compost_batches WHERE id = NEW.batch_id AND status = 'TERMINE' FOR UPDATE;
  IF dispo IS NULL THEN RAISE EXCEPTION 'LOT_NON_TERMINE' USING ERRCODE = 'CP001'; END IF;
  SELECT coalesce(sum(quantity_kg), 0) INTO deja FROM compost_distributions WHERE batch_id = NEW.batch_id AND id <> NEW.id;
  IF deja + NEW.quantity_kg > dispo THEN RAISE EXCEPTION 'STOCK_INSUFFISANT' USING ERRCODE = 'CP002'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER distribution_stock BEFORE INSERT OR UPDATE ON compost_distributions
  FOR EACH ROW EXECUTE FUNCTION check_distribution_stock();

CREATE FUNCTION check_batch_input() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE collecte numeric; utilise numeric;
BEGIN
  SELECT collected_kg INTO collecte FROM collection_confirmation_items WHERE id = NEW.confirmation_item_id FOR UPDATE;
  SELECT coalesce(sum(quantity_kg), 0) INTO utilise FROM batch_inputs WHERE confirmation_item_id = NEW.confirmation_item_id AND id <> NEW.id;
  IF utilise + NEW.quantity_kg > collecte THEN RAISE EXCEPTION 'INTRANT_EXCESSIF' USING ERRCODE = 'CP003'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER batch_input_limit BEFORE INSERT OR UPDATE ON batch_inputs
  FOR EACH ROW EXECUTE FUNCTION check_batch_input();
