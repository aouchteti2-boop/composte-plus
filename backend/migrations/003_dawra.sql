-- Dawra, la mascotte : jours d'activité, objectif du mois et badges du producteur.
CREATE TABLE companion_days (
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day     date NOT NULL,
  PRIMARY KEY (user_id, day)
);
CREATE TABLE companion_goals (
  user_id    integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  monthly_kg numeric(10,2) NOT NULL CHECK (monthly_kg >= 1 AND monthly_kg <= 50000),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE companion_badges (
  user_id   integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  badge     text NOT NULL,
  earned_at timestamptz NOT NULL DEFAULT now(),
  seen      boolean NOT NULL DEFAULT false,
  PRIMARY KEY (user_id, badge)
);
