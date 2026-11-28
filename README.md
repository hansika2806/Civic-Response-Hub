# Civic Response Hub

A real-time community issue reporting and response dashboard built with Angular, Spring Boot, Django, Maven, Jenkins, Ansible, and AWS.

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

This workspace currently has Node.js and Python but does not have Java or Maven on its PATH. The Spring service can still be built by Jenkins or on a machine with the listed Java/Maven requirements.

1. Start Django in one terminal:

   ```powershell
   cd backend/triage
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   python manage.py runserver 127.0.0.1:8001
   ```

2. Start Spring Boot in another terminal:

   ```powershell
   cd backend/spring
   mvn spring-boot:run
   ```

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
| `GET` | `/api/incidents` | List incidents, newest first |
| `POST` | `/api/incidents` | Report an issue; triage runs through Django |
| `PATCH` | `/api/incidents/{id}` | Assign, update status, or add a staff note |
| `GET` | `/api/analytics/summary` | Incident summary from Django |
| WebSocket | `/ws/incidents` | `incident.created` and `incident.updated` events |

Allowed statuses are `REPORTED`, `ACKNOWLEDGED`, `IN_PROGRESS`, and `RESOLVED`. Categories are `ROADS`, `LIGHTING`, `WATER`, `WASTE`, `PARKS`, and `OTHER`.

## AWS deployment

- Create an Ubuntu 24.04 EC2 instance, an RDS PostgreSQL database, an HTTPS Application Load Balancer, a private S3 bucket, and a CloudFront distribution. Set the ALB health check path to `/api/health`.
- Allow EC2 inbound traffic on port 80 from the ALB security group. Allow RDS PostgreSQL traffic from the EC2 security group only. Keep port 8001 private to the EC2 host.
- Add the ALB as a CloudFront custom origin. Set `/api/*` and `/ws/*` behaviors to the ALB with caching disabled. For `/ws/*`, forward all viewer headers (or at least `Sec-WebSocket-Key` and `Sec-WebSocket-Version`) so CloudFront can pass the WebSocket handshake. [CloudFront WebSocket setup](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/distribution-working-with.websockets.html)
- Set the default CloudFront origin to the private S3 bucket with Origin Access Control. Build output in `frontend/dist/civic-response-hub/browser` is synced there by Jenkins.
- Point Spring Boot at RDS using `DATABASE_URL`, `DATABASE_USERNAME`, and `DATABASE_PASSWORD`. The URL format is `jdbc:postgresql://HOST:5432/DATABASE`.
- Copy `ansible/inventory.ini.example` to `ansible/inventory.ini` and set the EC2 host address. Configure Jenkins credentials with these IDs: `civic-database-url`, `civic-database-credentials` (username/password), `civic-django-secret`, `civic-cors-origin` (the HTTPS CloudFront site origin), `civic-frontend-bucket`, `civic-cloudfront-id`, and `civic-ec2-ssh-key` (SSH Agent credential). Give the Jenkins agent an IAM role that can sync the frontend bucket and create CloudFront invalidations; keep the EC2 host reachable from that agent.
- Use a Linux Jenkins agent with label `linux-deploy`, Java 21, Maven, Python 3, Node.js 24, npm, Ansible, AWS CLI, and `tar`. The pipeline uses Jenkins Pipeline, Credentials Binding, and SSH Agent plugin steps.
- Run the Jenkins pipeline with `DEPLOY_TO_AWS` enabled only after the AWS resources, inventory, IAM role, and credentials are configured. Never commit AWS keys, database passwords, or an SSH private key.

The included Ansible playbook configures the EC2 host, installs Java/Python/Nginx, and deploys Spring Boot plus Django/Gunicorn. The pipeline does not provision AWS account resources. Use ACM for the ALB and CloudFront certificates and Route 53 (or your DNS provider) for the public domain. This community report form is not an emergency dispatch channel.

## Production hardening

This is a portfolio MVP. Before using it for a real public service, add authenticated resident/staff roles, rate limiting, audit history, image upload with content checks, and retention/privacy rules for location data. The current staff update endpoint is intentionally unauthenticated for a local demo and must be protected before public launch.
