/** Protect existing application records while installing additive schema changes. */
export function preservingBusinessRecords(
  statements: string[],
  additionalTables: string[] = [],
  additions: {
    columns?: Record<string, string[]>;
    rows?: Record<string, string>;
  } = {},
): string[] {
  const tables = [
    "users",
    "client_profiles",
    "appointments",
    "ai_generations",
    "inventory",
    "stylist_specialties",
    "inventory_transactions",
    "appointment_reviews",
    "appointment_product_usage",
    ...additionalTables,
  ];
  if (tables.some((name) => !/^[_a-z]+$/.test(name)))
    throw new Error("Invalid preservation table name");
  const rowGuards = Object.entries(additions.rows ?? {}).map(([table, key]) => {
    if (!tables.includes(table) || !/^[_a-z]+$/.test(key))
      throw new Error("Invalid preservation key");
    return `CREATE TEMP TABLE beautycore_guard_${table} ON COMMIT DROP AS SELECT ${key} FROM ${table}`;
  });
  const snapshot = tables
    .map((name) => {
      const columns = additions.columns?.[name] ?? [];
      if (columns.some((c) => !/^[_a-z]+$/.test(c)))
        throw new Error("Invalid preservation column");
      const row = columns.length
        ? `(to_jsonb(t)-ARRAY[${columns.map((c) => "'" + c + "'").join(",")}]::text[])`
        : "to_jsonb(t)";
      const key = additions.rows?.[name],
        filter = key
          ? ` WHERE t.${key} IN (SELECT ${key} FROM beautycore_guard_${name})`
          : "";
      return `SELECT '${name}' AS name,count(*)::bigint AS count,md5(coalesce(string_agg(md5(${row}::text),'' ORDER BY md5(${row}::text)),'')) AS fingerprint FROM ${name} t${filter}`;
    })
    .join(" UNION ALL ");
  return [
    `LOCK TABLE ${tables.join(",")} IN SHARE MODE`,
    ...rowGuards,
    `CREATE TEMP TABLE beautycore_migration_integrity ON COMMIT DROP AS ${snapshot}`,
    ...statements,
    `DO $preserve$ BEGIN IF EXISTS(SELECT * FROM beautycore_migration_integrity EXCEPT SELECT * FROM (${snapshot}) observed) OR EXISTS(SELECT * FROM (${snapshot}) observed EXCEPT SELECT * FROM beautycore_migration_integrity) THEN RAISE EXCEPTION 'Existing records changed; rolling back migration'; END IF; END $preserve$`,
    "SELECT name,count FROM beautycore_migration_integrity ORDER BY name",
  ];
}
