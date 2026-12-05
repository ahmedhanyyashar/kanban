const NAME = /^[a-z_][a-z0-9_]{0,62}$/;
const SECRET = /^[A-Za-z0-9_-]{16,128}$/;

/**
 * The statements that give the API's run-time database role the rights a request needs (read and write rows,
 * nothing else) and no right to change the schema. They run once as the role that owns the tables (the one
 * that applies migrations), and again after a migration adds a table the role must reach.
 */
export function runtimeRoleStatements(role: string, password: string) {
  if (!NAME.test(role)) throw new Error("The role name is not a plain name");
  if (!SECRET.test(password))
    throw new Error("The password must be 16 to 128 letters, digits, - or _");
  return [
    `DO $role$ BEGIN
      IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${role}') THEN
        CREATE ROLE ${role} LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE;
      ELSE
        ALTER ROLE ${role} LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE;
      END IF;
    END $role$`,
    `REVOKE CREATE ON SCHEMA public FROM PUBLIC`,
    `GRANT USAGE ON SCHEMA public TO ${role}`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${role}`,
    `GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${role}`,
    `REVOKE ALL ON TABLE _prisma_migrations FROM ${role}`,
    `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${role}`,
    `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO ${role}`,
  ];
}
