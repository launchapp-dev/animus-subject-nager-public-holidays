# animus-subject-nager-public-holidays

Nager.Date public holidays subject backend plugin for Animus.

This plugin reads the public Nager.Date API and exposes each country holiday as a `nager.public_holiday` subject. It defaults to U.S. holidays for the current UTC calendar year.

## Install

```sh
animus plugin install launchapp-dev/animus-subject-nager-public-holidays
```

## Use

```sh
animus subject list --kind nager.public_holiday --limit 5 --json
```

```sh
animus subject get --kind nager.public_holiday --id nager.public_holiday:US:2026-01-01:New%20Year%27s%20Day --json
```

## Configuration

- `NAGER_PUBLIC_HOLIDAYS_API_URL`: optional Nager.Date API base URL. Defaults to `https://date.nager.at/api/v3`.
- `NAGER_PUBLIC_HOLIDAYS_COUNTRY_CODE`: optional ISO 3166-1 alpha-2 country code. Defaults to `US`.
- `NAGER_PUBLIC_HOLIDAYS_COUNTRY_NAME`: optional display name for the configured country. Defaults to `United States`.
- `NAGER_PUBLIC_HOLIDAYS_YEAR`: optional calendar year. Defaults to the current UTC year.
- `NAGER_PUBLIC_HOLIDAYS_TYPE`: optional holiday type filter, for example `Public` or `Bank`.
- `NAGER_PUBLIC_HOLIDAYS_LOCAL_QUERY`: optional local text query applied to holidays after fetch.
- `NAGER_PUBLIC_HOLIDAYS_LIMIT`: optional maximum holiday count from 1 to 100. Defaults to 50.

## Source

- Nager.Date Holiday API: https://date.nager.at/api
- Nager.Date API reference: https://date.nager.at/swagger/index.html
