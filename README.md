# Bike Taxi Dispatch Platform

A Spring Boot REST backend for a classroom bike taxi dispatch simulation. It supports rider and captain accounts, admin captain review, location-based offers, ride status updates, OTP ride start, fare estimation, and ledger-based settlement. It uses straight-line coordinate distance and simulated locations; it does not connect to a maps provider, payment gateway, or live GPS service.

## Technologies

- Java 25
- Spring Boot 4
- Spring MVC, Spring Data JPA, Spring Security password hashing, Bean Validation, and WebSocket/STOMP
- Maven
- MySQL 8+ (H2 is used only by automated tests)

## Requirements and setup

Install Java 25 and MySQL 8 or newer. Create a database, or let MySQL create it for the configured user:

```sql
CREATE DATABASE biketaxi_dispatch;
```

Set database credentials and an admin key in the environment. Do not commit real credentials. The URL defaults to a local MySQL database and can be overridden.

PowerShell:

```powershell
$env:DB_USERNAME = 'your-mysql-user'
$env:DB_PASSWORD = 'your-mysql-password'
$env:DB_URL = 'jdbc:mysql://localhost:3306/biketaxi_dispatch?createDatabaseIfNotExist=true&useSSL=false&serverTimezone=UTC'
$env:ADMIN_API_KEY = 'use-a-private-demo-key'
./mvnw.cmd spring-boot:run
```

Bash:

```bash
export DB_USERNAME='your-mysql-user'
export DB_PASSWORD='your-mysql-password'
export DB_URL='jdbc:mysql://localhost:3306/biketaxi_dispatch?createDatabaseIfNotExist=true&useSSL=false&serverTimezone=UTC'
export ADMIN_API_KEY='use-a-private-demo-key'
./mvnw spring-boot:run
```

`DB_URL` is optional when using the default local URL. JPA currently updates the schema automatically with `spring.jpa.hibernate.ddl-auto=update`; Flyway is included as a dependency but disabled. Back up the demo database before changing entity schemas.

Optional environment settings:

| Variable | Default | Meaning |
| --- | ---: | --- |
| `FARE_BASE` | `25.00` | Base fare |
| `FARE_PER_KM` | `12.00` | Fare added per straight-line kilometer |
| `FARE_SURGE_MULTIPLIER` | `1.00` | Positive fare multiplier |
| `DISPATCH_RADIUS_KM` | `5.0` | Maximum pickup distance for captain offers |
| `DISPATCH_OFFER_EXPIRY_SECONDS` | `30` | Offer validity period |
| `CAPTAIN_SHARE` | `0.80` | Captain share of completed ride fare |

## API reference

All request and response bodies use JSON. Validation errors return `400`; unknown records return `404`; conflicting state changes return `409`. Admin routes require `X-Admin-Key: <ADMIN_API_KEY>`.

### Health and accounts

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Application and database connectivity status |
| `POST` | `/api/riders/register` | Register a rider |
| `POST` | `/api/riders/login` | Check rider email/password |
| `POST` | `/api/captains/register` | Apply as a captain; starts pending approval |
| `POST` | `/api/captains/login` | Check captain email/password |

Example rider registration:

```json
{
  "fullName": "Asha Patel",
  "email": "asha@example.com",
  "phoneNumber": "9000000000",
  "password": "demo-pass-123"
}
```

Example captain registration adds `"licenseNumber": "DL-12345"` to the same fields. Login body is `{"email":"asha@example.com","password":"demo-pass-123"}`. Login verifies credentials and returns the account record; it does not issue an authentication token.

### Admin

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/admin/captains/pending` | List captain applications |
| `GET` | `/api/admin/captains` | List all captain accounts and review statuses |
| `GET` | `/api/admin/riders` | List registered rider accounts |
| `PUT` | `/api/admin/captains/{id}/approve` | Approve a pending captain |
| `PUT` | `/api/admin/captains/{id}/reject` | Reject a pending captain |
| `GET` | `/api/admin/dashboard` | Account and ride counts |
| `GET` | `/api/admin/rides` | List all rides |

### Fare and ride flow

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/fares/estimate` | Estimate fare for coordinates |
| `POST` | `/api/rides` | Book a ride and create nearby captain offers |
| `GET` | `/api/rides/{id}` | Read a ride |
| `GET` | `/api/rides/rider/{id}` | Rider ride history |
| `GET` | `/api/rides/captain/{id}` | Captain ride history |
| `PUT` | `/api/rides/{id}/accept?captainId={id}` | Accept an unexpired offer |
| `PUT` | `/api/rides/{id}/reject?captainId={id}` | Reject an offer |
| `PUT` | `/api/rides/{id}/arrived?captainId={id}` | Mark arrival and return the demo OTP |
| `POST` | `/api/rides/{id}/start?captainId={id}` | Start with `{"otp":"123456"}` |
| `POST` | `/api/rides/{id}/complete?captainId={id}` | Complete and settle the ride; body may contain `{"finalFare":125.00}` |
| `POST` | `/api/rides/{id}/cancel` | Cancel with `{"actorType":"RIDER","actorId":1}` or captain details |

Fare and booking requests use four decimal coordinate values: `pickupLatitude`, `pickupLongitude`, `dropoffLatitude`, and `dropoffLongitude`. Coordinates are range-checked. Booking additionally accepts `riderId`, `pickupAddress`, and `dropoffAddress`.

### Captain, wallet, and earnings

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/captains/{id}/offers` | List current, unexpired offers |
| `PUT` | `/api/captains/{id}/availability` | Set `{"online":true}` or false |
| `PUT` | `/api/captains/{id}/location` | Update latitude and longitude |
| `GET` | `/api/captains/{id}/earnings` | Sum completed ride earnings |
| `GET` | `/api/riders/{id}/wallet` | Read rider balance from ledger entries |

Example location update: `{"latitude":12.9716,"longitude":77.5946}`.

### WebSocket updates

Connect STOMP clients to `/ws` and subscribe to `/topic/rides/{rideId}` for ride status updates. Local frontend origins `http://localhost:3000` and `http://localhost:5173` are allowed by CORS.

## Demo flow

1. Register a rider and a captain.
2. Approve the captain through the admin API using `X-Admin-Key`.
3. Set the captain's location near the pickup and set availability online.
4. Estimate a fare, then book the ride with pickup and destination coordinates.
5. Read the captain's offers and accept one before its expiry time.
6. Mark arrival, give the returned demo OTP to the rider, and submit it to start the ride.
7. Complete the ride, then read the rider wallet, captain earnings, ride history, and admin dashboard.

Example PowerShell calls:

```powershell
$headers = @{ 'Content-Type' = 'application/json' }
$adminHeaders = @{ 'X-Admin-Key' = $env:ADMIN_API_KEY }
Invoke-RestMethod -Method Post -Uri http://localhost:8080/api/riders/register -Headers $headers -Body '{"fullName":"Asha Patel","email":"asha@example.com","phoneNumber":"9000000000","password":"demo-pass-123"}'
Invoke-RestMethod -Method Post -Uri http://localhost:8080/api/captains/register -Headers $headers -Body '{"fullName":"Ravi Kumar","email":"ravi@example.com","phoneNumber":"9111111111","password":"demo-pass-123","licenseNumber":"DL-12345"}'
Invoke-RestMethod -Method Get -Uri http://localhost:8080/api/admin/captains/pending -Headers $adminHeaders
```

## Security and demo limits

Passwords are stored as BCrypt hashes. Admin APIs use a constant-time compared API key. Rider and captain login currently returns account details without a session/token; most non-admin APIs take account IDs in the URL, query, or request body and do not authenticate ownership. This is a classroom demo backend and must not be exposed as a public service until role-based authentication and per-account authorization are added.

The demo OTP is returned by the arrival API so a presenter can complete the flow. Fare distance is straight-line Haversine distance, not road routing. Captain locations must be updated by the client; no GPS simulator runs automatically. Wallet settlement is represented by immutable-style ledger rows and is not a real payment transfer.

## Tests

Run the test suite with:

```powershell
./mvnw.cmd test
```

or:

```bash
./mvnw test
```

The test profile uses an in-memory H2 database and includes a two-thread race test for captain acceptance and a repeated-completion ledger idempotency check. The application itself uses MySQL when run normally.

## Frontend

The React/Vite demo is in `frontend/`. Configure `VITE_BACKEND_URL` in `frontend/.env` if the backend is not at `http://localhost:8080`; Vite proxies `/api` and `/ws` to that address during development. Use `.env.example` as the template and keep `.env` local.

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The Rider and Captain portals register or sign in through the backend. Admin access uses the `ADMIN_API_KEY` environment value configured for Spring Boot. The frontend does not fake API data; requests show backend errors when the service is unavailable.

The ride statuses returned by the API include `SEARCHING` (requested and looking for a captain), `ACCEPTED`, `ARRIVED`, `IN_PROGRESS` (started), `COMPLETED`, and `CANCELLED`.
