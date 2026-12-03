CREATE TABLE auth_login_limits (
  identifier_hash VARCHAR(64) PRIMARY KEY CHECK (length(identifier_hash) = 64),
  window_started_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL CHECK (attempts > 0),
  blocked_until TIMESTAMPTZ
);

CREATE INDEX ix_auth_login_limits_window ON auth_login_limits(window_started_at);
