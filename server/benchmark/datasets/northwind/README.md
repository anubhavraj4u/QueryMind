# Northwind Benchmark Dataset

This dataset is used to benchmark DBSynaptix.

Database: PostgreSQL Northwind

Domain: Retail / Supply Chain

Purpose:
Evaluate retrieval accuracy, SQL generation, SQL execution,
latency, and token usage using real-world business queries.

## Loading it into PostgreSQL

`northwind.sql` is the PostgreSQL version of Northwind (14 tables, about 3,300 rows),
taken from https://github.com/pthom/northwind_psql. The original Northwind database
is from Microsoft and is distributed under the Microsoft Public License (Ms-PL),
see `LICENSE-northwind.txt`.

```
npm run demo:load -- "postgres://user:password@host:5432/northwind"
```

The script drops and recreates the Northwind tables in that database, so use an empty database.
