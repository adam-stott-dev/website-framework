# An S3 bucket that serves a static site through Cloudflare. The bucket uses
# S3 website hosting (so /about/ serves /about/index.html), but its policy only
# lets Cloudflare's IP ranges read it: visitors can't bypass Cloudflare's cache,
# WAF and TLS. S3 bills per GB stored and per request, with no fixed fee.
# No versioning by default: the site's source is in git, so redeploying an
# older commit is the rollback, and there are no old copies to pay for.

variable "hostname" {
  description = "The site's hostname. S3 website hosting needs the bucket to have this name."
  type        = string
}

variable "cloudflare_ipv4_cidrs" {
  description = "Cloudflare's IPv4 ranges (data.cloudflare_ip_ranges). S3 website endpoints are IPv4 only."
  type        = list(string)
}

variable "versioning" {
  description = "Keep old versions of files. Off by default: sites live in git, so a redeploy is the rollback."
  type        = bool
  default     = false
}

variable "noncurrent_days" {
  description = "With versioning on, how long old versions are kept."
  type        = number
  default     = 30
}

variable "expire_days" {
  description = "Delete every object this many days after upload (for preview buckets). 0 keeps them."
  type        = number
  default     = 0
}

variable "force_destroy" {
  description = "Allow terraform destroy to delete a bucket that still has files. Keep false for production."
  type        = bool
  default     = false
}

variable "tags" {
  type    = map(string)
  default = {}
}

resource "aws_s3_bucket" "site" {
  bucket        = var.hostname
  force_destroy = var.force_destroy
  tags          = var.tags
}

resource "aws_s3_bucket_ownership_controls" "site" {
  bucket = aws_s3_bucket.site.id
  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

# Everything stays blocked. A policy that only allows fixed IP ranges counts as
# non-public to S3, so Block Public Access can stay fully on.
resource "aws_s3_bucket_public_access_block" "site" {
  bucket                  = aws_s3_bucket.site.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_server_side_encryption_configuration" "site" {
  bucket = aws_s3_bucket.site.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_versioning" "site" {
  count  = var.versioning ? 1 : 0
  bucket = aws_s3_bucket.site.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "site" {
  bucket = aws_s3_bucket.site.id

  rule {
    id     = "abort-incomplete-uploads"
    status = "Enabled"
    filter {}
    abort_incomplete_multipart_upload {
      days_after_initiation = 1
    }
  }

  dynamic "rule" {
    for_each = var.versioning ? [1] : []
    content {
      id     = "expire-old-versions"
      status = "Enabled"
      filter {}
      noncurrent_version_expiration {
        noncurrent_days = var.noncurrent_days
      }
    }
  }

  dynamic "rule" {
    for_each = var.expire_days > 0 ? [1] : []
    content {
      id     = "expire-objects"
      status = "Enabled"
      filter {}
      expiration {
        days = var.expire_days
      }
    }
  }
}

resource "aws_s3_bucket_website_configuration" "site" {
  bucket = aws_s3_bucket.site.id
  index_document {
    suffix = "index.html"
  }
  error_document {
    key = "404.html"
  }
}

data "aws_iam_policy_document" "cloudflare_read" {
  statement {
    sid       = "CloudflareRead"
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.site.arn}/*"]
    principals {
      type        = "*"
      identifiers = ["*"]
    }
    condition {
      test     = "IpAddress"
      variable = "aws:SourceIp"
      values   = var.cloudflare_ipv4_cidrs
    }
  }
}

resource "aws_s3_bucket_policy" "site" {
  bucket     = aws_s3_bucket.site.id
  policy     = data.aws_iam_policy_document.cloudflare_read.json
  depends_on = [aws_s3_bucket_public_access_block.site]
}

output "bucket_name" {
  value = aws_s3_bucket.site.id
}

output "bucket_arn" {
  value = aws_s3_bucket.site.arn
}

output "website_endpoint" {
  description = "S3 website endpoint, the origin Cloudflare proxies to."
  value       = aws_s3_bucket_website_configuration.site.website_endpoint
}
