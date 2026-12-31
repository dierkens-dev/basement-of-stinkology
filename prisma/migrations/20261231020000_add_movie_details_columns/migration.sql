-- AlterTable
ALTER TABLE "Movie"
ADD COLUMN "title" TEXT,
ADD COLUMN "overview" TEXT,
ADD COLUMN "tagline" TEXT,
ADD COLUMN "releaseDate" TEXT,
ADD COLUMN "runtime" INTEGER,
ADD COLUMN "posterPath" TEXT,
ADD COLUMN "backdropPath" TEXT,
ADD COLUMN "voteAverage" DOUBLE PRECISION,
ADD COLUMN "genres" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "detailsFetchedAt" TIMESTAMP(3),
ADD COLUMN "detailsRefreshAttemptedAt" TIMESTAMP(3);

UPDATE "Movie"
SET
  "title" = CASE
    WHEN jsonb_typeof("moviedbJson" -> 'title') = 'string'
    THEN "moviedbJson" ->> 'title'
    ELSE NULL
  END,
  "overview" = CASE
    WHEN jsonb_typeof("moviedbJson" -> 'overview') = 'string'
    THEN "moviedbJson" ->> 'overview'
    ELSE NULL
  END,
  "tagline" = CASE
    WHEN jsonb_typeof("moviedbJson" -> 'tagline') = 'string'
    THEN "moviedbJson" ->> 'tagline'
    ELSE NULL
  END,
  "releaseDate" = CASE
    WHEN jsonb_typeof("moviedbJson" -> 'release_date') = 'string'
    THEN "moviedbJson" ->> 'release_date'
    ELSE NULL
  END,
  "runtime" = CASE
    WHEN jsonb_typeof("moviedbJson" -> 'runtime') = 'number' THEN
      CASE
        WHEN ("moviedbJson" ->> 'runtime') ~ '^-?[0-9]+(\.[0-9]+)?$' THEN
          CASE
            WHEN ("moviedbJson" ->> 'runtime')::numeric BETWEEN -2147483648 AND 2147483647
            THEN ROUND(("moviedbJson" ->> 'runtime')::numeric)::INTEGER
            ELSE NULL
          END
        ELSE NULL
      END
    ELSE NULL
  END,
  "posterPath" = CASE
    WHEN jsonb_typeof("moviedbJson" -> 'poster_path') = 'string'
    THEN "moviedbJson" ->> 'poster_path'
    ELSE NULL
  END,
  "backdropPath" = CASE
    WHEN jsonb_typeof("moviedbJson" -> 'backdrop_path') = 'string'
    THEN "moviedbJson" ->> 'backdrop_path'
    ELSE NULL
  END,
  "voteAverage" = CASE
    WHEN jsonb_typeof("moviedbJson" -> 'vote_average') = 'number' THEN
      CASE
        WHEN ("moviedbJson" ->> 'vote_average') ~ '^-?[0-9]+(\.[0-9]+)?([eE][+-]?[0-9]+)?$'
        THEN
          CASE
            WHEN ("moviedbJson" ->> 'vote_average')::NUMERIC = 0
            THEN 0::DOUBLE PRECISION
            WHEN ABS(("moviedbJson" ->> 'vote_average')::NUMERIC)
              BETWEEN 2.2250738585072014e-308 AND 1.7976931348623157e308
            THEN ("moviedbJson" ->> 'vote_average')::DOUBLE PRECISION
            ELSE NULL
          END
        ELSE NULL
      END
    ELSE NULL
  END,
  "genres" = COALESCE(
    (
      SELECT array_agg(genre ->> 'name' ORDER BY ordinality)
      FROM jsonb_array_elements(
        CASE
          WHEN jsonb_typeof("moviedbJson" -> 'genres') = 'array'
          THEN "moviedbJson" -> 'genres'
          ELSE '[]'::jsonb
        END
      ) WITH ORDINALITY AS item(genre, ordinality)
      WHERE jsonb_typeof(genre) = 'object'
        AND jsonb_typeof(genre -> 'name') = 'string'
    ),
    ARRAY[]::TEXT[]
  ),
  "detailsFetchedAt" = CASE
    WHEN jsonb_typeof("moviedbJson" -> 'id') = 'number'
      AND ("moviedbJson" ->> 'id') ~ '^[0-9]{1,10}$'
      AND ("moviedbJson" ->> 'id')::BIGINT = "themoviedbId"::BIGINT
      AND jsonb_typeof("moviedbJson" -> 'title') = 'string'
      AND btrim("moviedbJson" ->> 'title') <> ''
    THEN "updatedAt"
    ELSE NULL
  END
WHERE "moviedbJson" IS NOT NULL
  AND jsonb_typeof("moviedbJson") = 'object';
