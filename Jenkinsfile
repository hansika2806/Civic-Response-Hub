pipeline {
    agent { label 'linux-deploy' }

    options {
        timestamps()
        disableConcurrentBuilds()
    }

    parameters {
        booleanParam(name: 'DEPLOY_TO_AWS', defaultValue: false, description: 'Deploy after all build steps pass')
    }

    environment {
        AWS_REGION = 'ap-south-1'
        ANSIBLE_HOST_KEY_CHECKING = 'True'
    }

    stages {
        stage('Build Spring Boot') {
            steps {
                dir('backend/spring') {
                    sh 'mvn -B -DskipTests package'
                }
            }
        }

        stage('Check Django service') {
            steps {
                sh '''
                    python3 -m venv backend/triage/.venv
                    backend/triage/.venv/bin/pip install --disable-pip-version-check -r backend/triage/requirements.txt
                    backend/triage/.venv/bin/python backend/triage/manage.py check
                    backend/triage/.venv/bin/python -m compileall -q backend/triage/civic_triage backend/triage/triage
                '''
            }
        }

        stage('Build Angular') {
            steps {
                dir('frontend') {
                    sh 'npm install --no-audit --no-fund'
                    sh 'npm run build'
                }
            }
        }

        stage('Deploy to AWS') {
            when { expression { return params.DEPLOY_TO_AWS } }
            steps {
                withCredentials([
                    string(credentialsId: 'civic-database-url', variable: 'DATABASE_URL'),
                    usernamePassword(credentialsId: 'civic-database-credentials', usernameVariable: 'DATABASE_USERNAME', passwordVariable: 'DATABASE_PASSWORD'),
                    string(credentialsId: 'civic-django-secret', variable: 'DJANGO_SECRET_KEY'),
                    string(credentialsId: 'civic-cors-origin', variable: 'CORS_ALLOWED_ORIGIN'),
                    usernamePassword(credentialsId: 'civic-bootstrap-admin', usernameVariable: 'BOOTSTRAP_ADMIN_EMAIL', passwordVariable: 'BOOTSTRAP_ADMIN_PASSWORD'),
                    string(credentialsId: 'civic-frontend-bucket', variable: 'S3_BUCKET'),
                    string(credentialsId: 'civic-cloudfront-id', variable: 'CLOUDFRONT_DISTRIBUTION_ID')
                ]) {
                    sshagent(credentials: ['civic-ec2-ssh-key']) {
                        sh '''
                            tar -czf backend/triage-dist.tar.gz \
                                --exclude='.venv' --exclude='db.sqlite3' --exclude='__pycache__' --exclude='*.pyc' \
                                -C backend/triage .
                            ansible-playbook -i ansible/inventory.ini ansible/deploy.yml
                            aws s3 sync frontend/dist/civic-response-hub/browser "s3://${S3_BUCKET}/" --delete --region "${AWS_REGION}"
                            aws cloudfront create-invalidation --distribution-id "${CLOUDFRONT_DISTRIBUTION_ID}" --paths '/*' --region us-east-1
                        '''
                    }
                }
            }
        }
    }

    post {
        always {
            sh 'rm -rf backend/triage/.venv backend/triage-dist.tar.gz frontend/node_modules frontend/.angular || true'
        }
    }
}
