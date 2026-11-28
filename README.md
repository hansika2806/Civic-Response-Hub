# Cornerdesk

A real-time neighborhood issue log and response board built with Angular, Spring Boot, Django, Maven, Jenkins, Ansible, and AWS.

Residents can report local issues. Dispatchers can assign work and update status. The board refreshes immediately over WebSockets. Spring Boot owns incident records; Django provides lightweight text triage and analytics.

## Project layout

```text
backend/spring/       Incident API and WebSocket server (Spring Boot + Maven)
backend/triage/       Internal triage and analytics API (Django)
frontend/             Angular dispatcher and reporting UI
ansible/              EC2 configuration and application deployment
Jenkinsfile           CI and deployment pipeline
```

## Run locally

Requirements: Java 21, Maven 3.6.3+, Python 3.11+, Node.js 24+, and npm. The default Spring profile uses an in-memory H2 database, so PostgreSQL is not needed for local development.

1. Start Django in one terminal:

   ```powershell
   cd backend/triage
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   python manage.py migrate
   python manage.py runserver 127.0.0.1:8001
   ```

2. Start Spring Boot in another terminal:

   ```powershell
   cd backend/spring
   $env:BOOTSTRAP_ADMIN_EMAIL = 'admin@cornerdesk.local'
   $env:BOOTSTRAP_ADMIN_PASSWORD = 'Replace-With-Your-Own-12-Character-Password'
   mvn spring-boot:run
   ```

   The bootstrap account is created only if that email does not already exist. The local H2 database is in memory, so its accounts and reports reset whenever Spring Boot stops. Set your own password before starting the service.

3. Start Angular in a third terminal:

   ```powershell
   cd frontend
   npm install
   npm start
   ```

   Open `http://localhost:4200`. Angular proxies `/api` and `/ws` to Spring Boot on port 8080.

## API overview

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | API health |
| `GET` | `/api/auth/csrf` | Issue the CSRF cookie used by Angular forms |
| `GET` | `/api/auth/me` | Current signed-in account |
| `POST` | `/api/auth/register` | Create a resident account |
| `POST` | `/api/auth/login` | Sign in and start a session |
| `POST` | `/api/auth/logout` | End the current session |
| `GET` | `/api/incidents` | List incidents, newest first |
| `GET` | `/api/incidents/mine` | List the signed-in resident’s reports |
| `POST` | `/api/incidents` | Report an issue; triage runs through Django |
| `PATCH` | `/api/incidents/{id}` | Assign, update status, or add a staff note |
| `GET` | `/api/analytics/summary` | Incident summary from Django |
| `GET`, `POST` | `/api/admin/staff` | List and create staff accounts (admin only) |
| WebSocket | `/ws/incidents` | `incident.created` and `incident.updated` events |

## Roles and access

- **Resident:** register or report without an account, submit reports, and view their own reports when signed in. Public visitors can read the shared board.
- **Staff:** sign in to update report status, assignments, and staff notes. Staff access is created by an administrator.
- **Admin:** manage staff accounts. The first administrator is provisioned with `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD`.

For the AWS bootstrap password, use 12–72 letters, numbers, hyphens, or underscores so the systemd environment file can read it safely.

Spring Boot enforces these roles on API requests. Angular hides staff controls from residents, and the public board and live events omit staff-only notes and assignments. Login uses a server-side session with CSRF protection; passwords are stored as BCrypt hashes.

### First-run role setup

1. Start Spring Boot with `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` set in that terminal. Use the same values to sign in; there is no shared default admin password.
2. Open the app at `http://localhost:4200` and choose **Sign in**. After signing in as the administrator, choose **Manage staff** to create staff accounts.
3. Staff members sign in with the account created for them. Their report cards show status, assignment, and staff-note controls.
4. Residents can choose **Sign in → Create a resident account** to get a **My reports** filter. Reporting without an account remains available.

The bootstrap admin is created only when its email is not already present. With the default in-memory H2 database, users and reports are cleared whenever Spring Boot stops, so set the bootstrap variables again on the next start.

Allowed statuses are `REPORTED`, `ACKNOWLEDGED`, `IN_PROGRESS`, and `RESOLVED`. Categories are `ROADS`, `LIGHTING`, `WATER`, `WASTE`, `PARKS`, and `OTHER`.

## AWS deployment

- Create an Ubuntu 24.04 EC2 instance, an RDS PostgreSQL database, an HTTPS Application Load Balancer, a private S3 bucket, and a CloudFront distribution. Set the ALB health check path to `/api/health`.
- Allow EC2 inbound traffic on port 80 from the ALB security group. Allow RDS PostgreSQL traffic from the EC2 security group only. Keep port 8001 private to the EC2 host.
- Add the ALB as a CloudFront custom origin. Set `/api/*` and `/ws/*` behaviors to the ALB with caching disabled; forward session cookies and the `X-XSRF-TOKEN` header on API requests. For `/ws/*`, forward all viewer headers (or at least `Sec-WebSocket-Key` and `Sec-WebSocket-Version`) so CloudFront can pass the WebSocket handshake. [CloudFront WebSocket setup](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/distribution-working-with.websockets.html)
- Set the default CloudFront origin to the private S3 bucket with Origin Access Control. Build output in `frontend/dist/civic-response-hub/browser` is synced there by Jenkins.
- Point Spring Boot at RDS using `DATABASE_URL`, `DATABASE_USERNAME`, and `DATABASE_PASSWORD`. The URL format is `jdbc:postgresql://HOST:5432/DATABASE`.
- Copy `ansible/inventory.ini.example` to `ansible/inventory.ini` and set the EC2 host address. Configure Jenkins credentials with these IDs: `civic-database-url`, `civic-database-credentials` (username/password), `civic-django-secret`, `civic-cors-origin` (the HTTPS CloudFront site origin), `civic-bootstrap-admin` (username/password for the first administrator), `civic-frontend-bucket`, `civic-cloudfront-id`, and `civic-ec2-ssh-key` (SSH Agent credential). Give the Jenkins agent an IAM role that can sync the frontend bucket and create CloudFront invalidations; keep the EC2 host reachable from that agent.
- Use a Linux Jenkins agent with label `linux-deploy`, Java 21, Maven, Python 3, Node.js 24, npm, Ansible, AWS CLI, and `tar`. The pipeline uses Jenkins Pipeline, Credentials Binding, and SSH Agent plugin steps.
- Run the Jenkins pipeline with `DEPLOY_TO_AWS` enabled only after the AWS resources, inventory, IAM role, and credentials are configured. Never commit AWS keys, database passwords, or an SSH private key.

The included Ansible playbook configures the EC2 host, installs Java/Python/Nginx, and deploys Spring Boot plus Django/Gunicorn. The pipeline does not provision AWS account resources. Use ACM for the ALB and CloudFront certificates and Route 53 (or your DNS provider) for the public domain. This community report form is not an emergency dispatch channel.

## Production hardening

This is a portfolio MVP. Before using it for a real public service, add rate limiting, audit history, password recovery, image upload with content checks, and retention/privacy rules for location data. Configure unique bootstrap credentials and keep them in a secrets manager; never use a shared demo password in production.
