-- READ-ONLY. Run before deploying v3 to see who will be asked to choose a new name.
SELECT 'players' AS what, COUNT(*) AS n FROM players
UNION ALL SELECT 'generic/empty names', COUNT(*) FROM players WHERE name IS NULL OR TRIM(name)='' OR LOWER(TRIM(name))='driver'
UNION ALL SELECT 'names that are not v3-valid', COUNT(*) FROM players WHERE name IS NOT NULL AND name GLOB '*[^A-Za-z0-9_]*'
UNION ALL SELECT 'devices sharing a name with another device', COUNT(*) FROM players WHERE LOWER(TRIM(name)) IN (SELECT LOWER(TRIM(name)) FROM players GROUP BY LOWER(TRIM(name)) HAVING COUNT(*)>1);
