# BloodLink Web Portal

Next.js 15 / React 19 application using JavaScript only.

## Run locally

```powershell
Copy-Item .env.example .env.local
npm install
npm run dev
```

Open http://localhost:3000. Run the Express API separately from the repository root.

Set `NEXT_PUBLIC_API_BASE_URL` to the API base URL, for example `http://localhost:4000/api/v1`.

## Current portal workflows

- Account registration and sign-in.
- Refresh-cookie session restoration and sign-out.
- Donor profile creation and permitted self-service updates.
- Appointment slot lookup by branch public UUID.
- Appointment booking, history and donor cancellation.

Organization and hospital administration, laboratory, inventory, blood request, issue and dispatch portals are not represented as completed UI workflows yet. Implement them against the existing API/data model before production use.
