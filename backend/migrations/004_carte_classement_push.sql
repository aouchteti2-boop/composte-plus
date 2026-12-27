-- Carte, classement par quartier, notifications du navigateur et confirmations faites hors connexion.
ALTER TABLE composting_centres ADD COLUMN latitude double precision, ADD COLUMN longitude double precision,
  ADD CHECK ((latitude IS NULL) = (longitude IS NULL)), ADD CHECK (latitude BETWEEN -90 AND 90), ADD CHECK (longitude BETWEEN -180 AND 180);
ALTER TABLE collection_requests ADD COLUMN latitude double precision, ADD COLUMN longitude double precision,
  ADD CHECK ((latitude IS NULL) = (longitude IS NULL)), ADD CHECK (latitude BETWEEN -90 AND 90), ADD CHECK (longitude BETWEEN -180 AND 180);
ALTER TABLE users ADD COLUMN district text;

-- Une confirmation envoyée deux fois après une coupure de réseau garde le même identifiant : elle n'est enregistrée qu'une fois.
ALTER TABLE collection_confirmations ADD COLUMN client_ref uuid UNIQUE;

CREATE TABLE push_subscriptions (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint   text NOT NULL UNIQUE,
  p256dh     text NOT NULL,
  auth       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON push_subscriptions (user_id);
CREATE TABLE app_settings (key text PRIMARY KEY, value text NOT NULL);

-- Les notifications déjà présentes ne sont pas renvoyées.
ALTER TABLE notifications ADD COLUMN pushed boolean NOT NULL DEFAULT true;
ALTER TABLE notifications ALTER COLUMN pushed SET DEFAULT false;
CREATE INDEX ON notifications (id) WHERE NOT pushed;
