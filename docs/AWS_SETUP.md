# AWS S3 setup (no resources created by this project)

CloudVault uses AWS SDK for Java v2's S3 client and presigner. No AWS account or paid resources are created automatically.

1. Create a private S3 bucket in the target region using your organization's naming/encryption standards.
2. Enable block-public-access settings and server-side encryption. Consider versioning, lifecycle rules, access logging, replication, and backup separately.
3. Give the application an IAM role (preferred) or narrowly scoped access keys. Scope permissions to the one bucket and required object operations: `s3:GetBucketLocation`, `s3:ListBucket` if required by operations, and `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject` for the application prefix. Do not grant account-wide or public ACL permissions.
4. Set `STORAGE_PROVIDER=s3`, `S3_BUCKET`, and `S3_REGION`. Leave `S3_ENDPOINT` unset for AWS. In ECS/EKS/EC2 use workload identity/instance roles instead of static secrets. The AWS SDK default credentials chain is used if explicit `S3_ACCESS_KEY`/`S3_SECRET_KEY` are not configured.
5. Keep IAM and bucket policies deny-by-default. Test upload/download/delete in a non-production bucket and inspect CloudTrail before rollout.

`S3ObjectStorage` provides private object put/copy/get/delete and short-lived signed downloads. The current project does not implement an AWS S3 Glacier storage-class transition, asynchronous restore state, or tier-aware retrieval messaging. Use an AWS lifecycle rule only after designing the missing restore workflow; a cold-tier object can fail normal downloads until restored.
