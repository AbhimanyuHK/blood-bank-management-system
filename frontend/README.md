# BloodLink Web Portal

Next.js 15 / React 19 application written in JavaScript only.

## Run on Windows

From the repository root:

~~~powershell
cd frontend
Copy-Item .env.example .env.local
npm install
npm run dev
~~~

Open http://localhost:3000. Run the Express API separately from the repository root and set CORS_ORIGINS=http://localhost:3000.

Set NEXT_PUBLIC_API_BASE_URL in .env.local if the API is not at http://localhost:4000/api/v1.

## Workspaces

- Home: account registration/sign-in, personal overview and navigation.
- Donor: self-service profile, appointment lookup, booking, history and cancellation.
- Blood request centre (/requests): submit and track personal public requests or hospital requests using a hospital organization UUID.
- Branch operations (/operations): authenticated branch context and API-driven workflow console for request queue/review, inventory, laboratory, component processing/release, issues and dispatch.

Operational actions are available only when the signed-in account has the matching organization/branch permission. Replace sample UUIDs and catalogue codes in the operations workspace with values from the test database.

The portal does not make medical decisions. It does not calculate donor eligibility, lab interpretation, compatibility or release rules.
