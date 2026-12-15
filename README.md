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

## Repository contents

| Path | Contents |
|---|---|
| `Cloud Clearance MC/` | Source code of the website: HTML pages, CSS styles and JavaScript for all four roles |
| `Cloud Clearance MC/system-mechanics-notes.md` | Technical notes: how each role, payment, clearance and the Audit Trail work |
| `Cloud Clearance MC/payment-gateway-notes.md` | Notes on the payment gateway (GCash, Maya, Land Bank) |
| `cloudclearance-server-mc/cloudclearance-server/` | Java Spring Boot server (Maven project) |
| `.../src/main/java/edu/mabini/cloudclearance/` | Java source code: controllers (`StateController`, `RoleController`, `RecordsController`) and data classes |
| `.../src/main/resources/static/` | The website pages served by the server |
| `.../src/main/resources/schema.sql` | Creates the `app_state` table when the server starts |
| `.../real-tables.sql` | Supabase tables (students, payments, settlements, clearance requests, receipts, signatories, activity log and more) and the `cc_sync_tables` trigger |
| `.../create-table.sql` | The `app_state` table, for creating it by hand |
| `.../src/main/resources/application.properties.example` | Configuration template (database address, user and password) |
| `.../pom.xml` | Java dependencies (Maven) |

## Requirements

| Software | Version | Used for |
|---|---|---|
| Java JDK | 21 | Running the Spring Boot server |
| Maven | Included (`mvnw` / `mvnw.cmd`) | Downloads the dependencies and runs the server; no separate install needed |
| Docker Desktop | Latest | Running Supabase on your computer |
| Supabase (self-hosted) | Latest | PostgreSQL database |
| Web browser | Chrome or Edge | Opening the system |

Java dependencies (downloaded automatically from `pom.xml`): Spring Boot 4.2 (Web MVC, JDBC) and the PostgreSQL driver.

## Setup

1. **Start Supabase.** Follow Supabase's self-hosting guide with Docker, then start it with `docker compose up -d`.
2. **Create the tables.** In Supabase Studio, open **SQL Editor** and run `real-tables.sql`.
   (`app_state` is created automatically by the server from `schema.sql`.)
3. **Configure the server.** In `cloudclearance-server-mc/cloudclearance-server/src/main/resources/`, copy
   `application.properties.example` to `application.properties`, then fill in:
   - `spring.datasource.username`: `postgres.` followed by `POOLER_TENANT_ID` from Supabase's `.env` file
   - `spring.datasource.password`: `POSTGRES_PASSWORD` from Supabase's `.env` file
4. **Run the server.** In the `cloudclearance-server` folder:

   ```
   ./mvnw spring-boot:run
   ```

   On Windows Command Prompt use `mvnw.cmd spring-boot:run`.

5. **Open the system** at `http://localhost:8080/frontindex.html`.
   Other computers on the same network use the server's IP address, for example `http://192.168.1.10:8080/frontindex.html`.

## First use

- Each sign-in page shows a **Register** form on the first visit. Register the administrator first, then the Treasurer and the Dean, then the students.
- The administrator opens the enrollment period and sets the fees before students pay.

## Deployment

The server runs on one computer on the school network (port 8080). Students and signatories open it from any
browser on the same network. All records are kept in the Supabase database.

## Security

`application.properties` (it holds the real database password) and `.env` are listed in `.gitignore`
and are never uploaded to this repository. Only the template `application.properties.example` is included.
