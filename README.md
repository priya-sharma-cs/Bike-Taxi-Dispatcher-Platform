# Bike Taxi Dispatch Platform

A Spring Boot REST backend and React/Vite frontend for a bike-taxi dispatch demo. Riders and captains use the same India-filtered place search and interactive OpenStreetMap picker. Riders can preview an OSRM road route and fare and book rides; approved, online, available captains receive nearby offers and advance the ride lifecycle. Captain operating locations are selected manually for the demo, not read from live GPS. Settlement is ledger-only.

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

Set database credentials and an admin key in the environment. Do not commit real credentials. Normal application startup uses MySQL; H2 is reserved for automated tests.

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
| `FARE_PER_KM` | `12.00` | Fare added per OSRM road kilometer |
| `FARE_SURGE_MULTIPLIER` | `1.00` | Positive fare multiplier |
| `DISPATCH_RADIUS_KM` | `5.0` | Maximum pickup distance for captain offers |
| `DISPATCH_OFFER_EXPIRY_SECONDS` | `30` | Offer validity period |
| `CAPTAIN_SHARE` | `0.80` | Captain share of completed ride fare |
| `OSRM_BASE_URL` | Public OSRM demo service | OSRM routing endpoint |
| `GEOCODING_BASE_URL` | Public Nominatim service | Nominatim geocoding endpoint |
| `GEOCODING_USER_AGENT` | `BikeTaxiDispatchPlatform/1.0` | Identifying User-Agent for geocoding requests |
| `GEOCODING_COUNTRY_CODES` | `in` | Country-code filter for place search |
| `RIDE_START_OTP_TTL_SECONDS` | `300` | Ride-start code lifetime |
| `RIDE_START_OTP_MAX_ATTEMPTS` | `5` | Incorrect captain entry attempts before invalidation |
| `RIDE_OTP_ENCRYPTION_KEY` | Random per process if unset | Stable secret used to encrypt rider-retrievable ride codes |
| `RIDER_SESSION_TTL_SECONDS` | `43200` | Rider session lifetime |

## API reference

All request and response bodies use JSON. Validation errors return `400`; unknown records return `404`; conflicting state changes return `409`. Admin routes require `X-Admin-Key: <ADMIN_API_KEY>`.

### Health and accounts

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Application and database connectivity status |
| `POST` | `/api/riders/register` | Register a rider |
| `POST` | `/api/riders/login` | Authenticate a rider and issue a short-lived bearer session |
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

Example captain registration adds `"licenseNumber": "DL-12345"` to the same fields. Login body is `{"email":"asha@example.com","password":"demo-pass-123"}`. Rider registration/login returns the rider id and a bearer access token; the frontend keeps this token in session storage. Captain login returns the account record and remains the existing account-id-based demo flow.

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

### Captain location and dispatch

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/captains/{id}/location` | Read the captain's saved operating coordinates, address, and online status |
| `GET` | `/api/captains/{id}` | Refresh the captain account and approval status |
| `PUT` | `/api/captains/{id}/location` | Save a selected operating location; requires `latitude`, `longitude`, and a readable `address` |
| `PUT` | `/api/captains/{id}/availability` | Go online/offline; going online requires a saved location |
| `GET` | `/api/captains/{id}/offers` | Return unexpired pending offers |
| `PUT` | `/api/rides/{rideId}/accept?captainId={id}` | Accept an offer if it is still available |

Example location update: `{"latitude":12.9716,"longitude":77.5946,"address":"MG Road, Bengaluru"}`. The saved location row stores the address and coordinates in MySQL.

### Fare and ride flow

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/locations/search?q={query}` | Search place names and addresses through Nominatim |
| `GET` | `/api/locations/reverse?latitude={lat}&longitude={lon}` | Resolve a selected map coordinate to an address |
| `POST` | `/api/fares/estimate` | Return OSRM road distance, duration, route geometry, and configured fare |
| `POST` | `/api/rides` | Recalculate route-based fare, book the ride, and create nearby captain offers |
| `GET` | `/api/rides/{id}` | Read a ride |
| `GET` | `/api/rides/rider/{id}` | Rider ride history |
| `GET` | `/api/rides/captain/{id}` | Captain ride history |
| `GET` | `/api/rides/{id}/start-otp` | Retrieve the ride-start code; requires the owning rider's bearer session |
| `PUT` | `/api/rides/{id}/accept?captainId={id}` | Accept an unexpired offer |
| `PUT` | `/api/rides/{id}/reject?captainId={id}` | Reject an offer |
| `PUT` | `/api/rides/{id}/arrived?captainId={id}` | Mark arrival and create a private ride-start code; does not return the code |
| `PUT` | `/api/rides/{id}/start-otp/reissue?captainId={id}` | Reissue a code for the assigned captain after arrival |
| `POST` | `/api/rides/{id}/start?captainId={id}` | Start only after the assigned captain submits the rider-provided code |
| `POST` | `/api/rides/{id}/complete?captainId={id}` | Complete and settle the ride; body may contain `{"finalFare":125.00}` |
| `POST` | `/api/rides/{id}/cancel` | Cancel with `{"actorType":"RIDER","actorId":1}` or captain details |

Fare and booking requests use four decimal coordinate values: `pickupLatitude`, `pickupLongitude`, `dropoffLatitude`, and `dropoffLongitude`. Coordinates are range-checked. Booking additionally accepts `riderId`, `pickupAddress`, and `dropoffAddress`.

Fare responses also contain `distanceKm`, `estimatedDurationMinutes`, `estimatedFare`, and `routeCoordinates`.

### Captain, wallet, and earnings

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/captains/{id}/offers` | List current, unexpired offers |
| `PUT` | `/api/captains/{id}/availability` | Set `{"online":true}` or false |
| `PUT` | `/api/captains/{id}/location` | Update latitude and longitude |
| `GET` | `/api/captains/{id}/earnings` | Sum completed ride earnings |
| `GET` | `/api/riders/{id}/wallet` | Read rider balance from ledger entries |

### WebSocket updates

Connect STOMP clients to `/ws` and subscribe to `/topic/rides/{rideId}` for ride status updates or `/topic/captains/{captainId}/offers` for new captain requests. Messages are sent after database commit. The Captain page also polls the offers REST endpoint every five seconds as a fallback. Local frontend origins `http://localhost:3000` and `http://localhost:5173` are allowed by CORS.

## Demo flow

1. Register a rider and a captain.
2. Approve the captain through the admin API using `X-Admin-Key`.
3. In the Captain page, search for an operating address or click the map, save it, then set availability online. This is a manually selected demo location, not live GPS.
4. Search pickup and destination places, or choose points on the map. The frontend submits address searches explicitly instead of requesting per-keystroke autocomplete.
5. Preview the returned road route, distance, duration, and fare, then book the ride.
6. Read the captain's offers and accept one before its expiry time.
7. Mark arrival. The signed-in rider views the code in ride details and tells it to the captain; no SMS is sent. The captain enters it manually. Codes expire, are invalidated after repeated incorrect attempts, and are cleared after successful start or cancellation.
8. Complete the ride, then read the rider wallet, captain earnings, ride history, and admin dashboard.

Example PowerShell calls:

```powershell
$headers = @{ 'Content-Type' = 'application/json' }
$adminHeaders = @{ 'X-Admin-Key' = $env:ADMIN_API_KEY }
Invoke-RestMethod -Method Post -Uri http://localhost:8080/api/riders/register -Headers $headers -Body '{"fullName":"Asha Patel","email":"asha@example.com","phoneNumber":"9000000000","password":"demo-pass-123"}'
Invoke-RestMethod -Method Post -Uri http://localhost:8080/api/captains/register -Headers $headers -Body '{"fullName":"Ravi Kumar","email":"ravi@example.com","phoneNumber":"9111111111","password":"demo-pass-123","licenseNumber":"DL-12345"}'
Invoke-RestMethod -Method Get -Uri http://localhost:8080/api/admin/captains/pending -Headers $adminHeaders
```

## Security and demo limits

Passwords and ride-start codes are stored as BCrypt hashes. Rider session tokens are stored hashed and are required for the rider-only code retrieval endpoint; the OTP is additionally encrypted so it can be shown to that rider. Configure a stable, high-entropy `RIDE_OTP_ENCRYPTION_KEY` if codes must remain retrievable across backend restarts. When unset, the process generates a random key and outstanding codes cannot be decrypted after restart; the captain can reissue a code.

Admin APIs use a constant-time compared API key. Most legacy rider/captain APIs still take account IDs in URLs, query parameters, or request bodies without verifying account ownership. This is a classroom demo backend and must not be exposed publicly until role-based authentication and per-account authorization are added.

Public Nominatim policy does not allow keystroke autocomplete. This app uses user-submitted searches, a backend proxy, an identifying User-Agent, in-memory caching, and a per-process request throttle. The public geocoder and OSRM demo service have usage limits/no production SLA; use a suitable hosted or self-managed service for production, and coordinate rate limiting/caching across instances. OSRM uses its `driving` profile, not a bike-specific routing profile. If routing fails, fare estimation and booking fail rather than substituting a made-up fare.

Captain location updates are manually selected and saved; they are not GPS. Dispatch uses the saved captain coordinates and the configured straight-line radius. Wallet settlement is represented by ledger rows and is not a real payment transfer. SMS delivery is not implemented.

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
