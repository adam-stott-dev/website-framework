# Optional data store: one DynamoDB table in on-demand mode, so it costs
# nothing when idle and scales with traffic. Uses the single-table pattern
# (pk/sk keys) with an expiresAt attribute for automatic clean-up.

variable "name" {
  type = string
}

variable "point_in_time_recovery" {
  description = "Continuous backups (billed per GB). Worth it in production once real data lives here."
  type        = bool
  default     = false
}

variable "deletion_protection" {
  type    = bool
  default = false
}

variable "tags" {
  type    = map(string)
  default = {}
}

resource "aws_dynamodb_table" "this" {
  name                        = var.name
  billing_mode                = "PAY_PER_REQUEST"
  hash_key                    = "pk"
  range_key                   = "sk"
  deletion_protection_enabled = var.deletion_protection

  attribute {
    name = "pk"
    type = "S"
  }

  attribute {
    name = "sk"
    type = "S"
  }

  ttl {
    attribute_name = "expiresAt"
    enabled        = true
  }

  point_in_time_recovery {
    enabled = var.point_in_time_recovery
  }

  server_side_encryption {
    enabled = false # false = the free AWS-owned key; true would add a KMS key fee.
  }

  tags = var.tags
}

output "table_name" {
  value = aws_dynamodb_table.this.name
}

output "table_arn" {
  value = aws_dynamodb_table.this.arn
}
