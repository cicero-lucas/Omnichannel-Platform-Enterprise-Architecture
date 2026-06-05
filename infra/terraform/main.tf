terraform {
  required_version = ">= 1.7.0"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 5.40" }
  }
  backend "s3" {
    bucket         = "omnichannel-terraform-state"
    key            = "production/terraform.tfstate"
    region         = "us-east-1"
    encrypt        = true
    dynamodb_table = "omnichannel-terraform-locks"
  }
}

provider "aws" {
  region = var.aws_region
  default_tags {
    tags = {
      Project     = "omnichannel-platform"
      Environment = var.environment
      ManagedBy   = "terraform"
    }
  }
}

# ─── Networking ───────────────────────────────────────────────────────────────

module "networking" {
  source      = "./modules/networking"
  environment = var.environment
  vpc_cidr    = var.vpc_cidr
  azs         = var.availability_zones
}

# ─── EKS Cluster ──────────────────────────────────────────────────────────────

module "eks" {
  source          = "./modules/eks"
  cluster_name    = "omnichannel-${var.environment}"
  cluster_version = "1.29"
  vpc_id          = module.networking.vpc_id
  subnet_ids      = module.networking.private_subnet_ids
  environment     = var.environment

  node_groups = {
    general = {
      instance_types = ["m6i.xlarge"]
      min_size       = 3
      max_size       = 20
      desired_size   = 5
    }
    ml_workloads = {
      instance_types = ["c6i.2xlarge"]
      min_size       = 1
      max_size       = 10
      desired_size   = 2
      labels         = { workload = "ml" }
      taints         = [{ key = "workload", value = "ml", effect = "NO_SCHEDULE" }]
    }
  }
}

# ─── RDS PostgreSQL Multi-AZ ──────────────────────────────────────────────────

module "rds" {
  source             = "./modules/rds"
  identifier         = "omnichannel-${var.environment}"
  engine_version     = "16.2"
  instance_class     = var.environment == "production" ? "db.r6g.xlarge" : "db.t3.medium"
  multi_az           = var.environment == "production"
  vpc_id             = module.networking.vpc_id
  subnet_ids         = module.networking.database_subnet_ids
  security_group_ids = [module.networking.rds_sg_id]

  backup_retention_period = 7
  deletion_protection     = var.environment == "production"
  storage_encrypted       = true
  kms_key_id              = aws_kms_key.rds.arn
}

# ─── ElastiCache Redis ────────────────────────────────────────────────────────

module "elasticache" {
  source             = "./modules/elasticache"
  cluster_id         = "omnichannel-${var.environment}"
  node_type          = var.environment == "production" ? "cache.r6g.large" : "cache.t3.micro"
  num_cache_nodes    = var.environment == "production" ? 3 : 1
  vpc_id             = module.networking.vpc_id
  subnet_ids         = module.networking.private_subnet_ids
  security_group_ids = [module.networking.redis_sg_id]
  at_rest_encryption = true
  transit_encryption = true
}

# ─── MSK (Kafka) ──────────────────────────────────────────────────────────────

module "kafka" {
  source         = "./modules/kafka"
  cluster_name   = "omnichannel-${var.environment}"
  kafka_version  = "3.6.0"
  broker_count   = var.environment == "production" ? 3 : 1
  instance_type  = var.environment == "production" ? "kafka.m5.xlarge" : "kafka.t3.small"
  vpc_id         = module.networking.vpc_id
  subnet_ids     = module.networking.private_subnet_ids
  storage_size   = var.environment == "production" ? 1000 : 100
  encryption_at_rest_kms_key_arn = aws_kms_key.kafka.arn
}

# ─── KMS Keys ─────────────────────────────────────────────────────────────────

resource "aws_kms_key" "rds" {
  description             = "KMS key for RDS encryption"
  deletion_window_in_days = 7
  enable_key_rotation     = true
}

resource "aws_kms_key" "kafka" {
  description             = "KMS key for MSK encryption"
  deletion_window_in_days = 7
  enable_key_rotation     = true
}

# ─── S3 Data Lake ─────────────────────────────────────────────────────────────

resource "aws_s3_bucket" "data_lake" {
  bucket = "omnichannel-datalake-${var.environment}-${data.aws_caller_identity.current.account_id}"
}

resource "aws_s3_bucket_versioning" "data_lake" {
  bucket = aws_s3_bucket.data_lake.id
  versioning_configuration { status = "Enabled" }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "data_lake" {
  bucket = aws_s3_bucket.data_lake.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm     = "aws:kms"
      kms_master_key_id = aws_kms_key.rds.arn
    }
  }
}

# ─── WAF ──────────────────────────────────────────────────────────────────────

resource "aws_wafv2_web_acl" "main" {
  name  = "omnichannel-waf-${var.environment}"
  scope = "CLOUDFRONT"

  default_action { allow {} }

  rule {
    name     = "AWSManagedRulesCommonRuleSet"
    priority = 1
    override_action { none {} }
    statement {
      managed_rule_group_statement {
        name        = "AWSManagedRulesCommonRuleSet"
        vendor_name = "AWS"
      }
    }
    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "CommonRuleSet"
      sampled_requests_enabled   = true
    }
  }

  visibility_config {
    cloudwatch_metrics_enabled = true
    metric_name                = "omnichannel-waf"
    sampled_requests_enabled   = true
  }
}

data "aws_caller_identity" "current" {}
