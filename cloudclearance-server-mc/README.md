# CloudClearance MC

**Cloud-Based Online Clearance and Inter-Departmental Tracking System**
Capstone project, BS Computer Science, College of Computer Studies, Mabini Colleges.

CloudClearance MC moves the student clearance process online. A student pays the school fees,
the Treasurer confirms the payment, the administrator gives the final confirmation and sends
the official receipt, the student requests clearance, the Dean signs it, the administrator
releases it, and the student downloads the signed clearance to enroll in the next term.

## Roles

| Role | What they do |
|---|---|
| **Student** | Registers with the Student ID, pays fees (GCash, Maya, Land Bank online), requests clearance, views receipts, downloads the clearance |
| **Treasurer** | Confirms or returns each student payment (first confirmation) |
| **Dean** | Reviews clearance requests, edits the clearance text and signs with the saved signature |
| **Administrator** | Manages students, fees, enrollment periods, final payment confirmation, clearance release and the Audit Trail |

## Technology

- **Front end:** HTML, CSS and JavaScript (no framework)
- **Back end:** Java 21, Spring Boot 4.2 (`server/`)
- **Database:** Supabase (PostgreSQL), self-hosted with Docker

## Folders

| Folder | Contents |
|---|---|
| `web/` | The website pages, styles and scripts, plus the project notes (`system-mechanics-notes.md`, `payment-gateway-notes.md`) |
| `server/` | The Spring Boot server. Its `src/main/resources/static/` holds the same pages, served at `http://localhost:8080` |
| `server/real-tables.sql` | The Supabase tables, filled from the live data by the `cc_sync_tables` trigger |

## Running it

1. Start Supabase (Docker).
2. Copy `server/src/main/resources/application.properties.example` to `application.properties`
   in the same folder and paste the database password into it. This file is never uploaded.
3. In the `server` folder, run:

   ```
   ./mvnw spring-boot:run
   ```

4. Open `http://localhost:8080/frontindex.html`.

## Security note

`application.properties` (the real database settings) and `.env` are listed in `.gitignore`
and are not part of this repository.
