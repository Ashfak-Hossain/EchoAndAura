# Amazon SES in ap-south-1: the rollback mailer since ADR-057 (Cloudflare
# Email Service sends). AWS.md → SES. Its DNS records are in
# ../cloudflare/ryyvex.tf.
#
# Not here, on purpose:
# - Account-level settings: suppression list, VDM, Auto Validation. The
#   provider can't express Auto Validation, and its suppression resource
#   writes without it, which could switch Auto Validation back on (it
#   silently drops mail). `pnpm infra:check` guards all three.
# - The two Gmail identities: private addresses, only needed while the
#   account is in the sandbox.
# - Production access: a support case, not a setting.

# Easy DKIM, RSA 2048: SES signs as ryyvex.org with the keys the three
# _domainkey CNAMEs publish. No configuration set: a dangling default
# breaks every send (ADR-039).
resource "aws_sesv2_email_identity" "site" {
  email_identity = local.domain

  lifecycle {
    prevent_destroy = true
  }
}

# The three Easy DKIM tokens, for the _domainkey CNAMEs in
# ../cloudflare/ryyvex.tf. Not secret: they are public DNS records.
output "ses_dkim_tokens" {
  description = "CNAME <token>._domainkey.<domain> → <token>.dkim.amazonses.com"
  value       = aws_sesv2_email_identity.site.dkim_signing_attributes[0].tokens
}

# Custom MAIL FROM (mail.ryyvex.org): bounces return to SES and SPF
# aligns with the From domain. Its MX and TXT are in ryyvex.tf.
resource "aws_sesv2_email_identity_mail_from_attributes" "site" {
  email_identity         = aws_sesv2_email_identity.site.email_identity
  mail_from_domain       = "mail.${local.domain}"
  behavior_on_mx_failure = "USE_DEFAULT_VALUE"
}

# Off: SNS carries bounces and complaints. SES turns this back on by
# itself if a publish fails (topic deleted, policy broken); then a plan
# shows it.
resource "aws_sesv2_email_identity_feedback_attributes" "site" {
  email_identity           = aws_sesv2_email_identity.site.email_identity
  email_forwarding_enabled = false

  # SES wants both topics set before forwarding goes off, so that bounces
  # always have somewhere to go.
  depends_on = [
    aws_ses_identity_notification_topic.site_bounce,
    aws_ses_identity_notification_topic.site_complaint,
  ]
}

# --- Bounce and complaint notifications (ADR-039) ----------------------
# On the identity, not a configuration set. Delivery: none (one email per
# ticket would bury the rest).

resource "aws_ses_identity_notification_topic" "site_bounce" {
  identity                 = aws_sesv2_email_identity.site.email_identity
  notification_type        = "Bounce"
  topic_arn                = aws_sns_topic.ses_feedback.arn
  include_original_headers = true

  # SES refuses a topic it may not publish to yet.
  depends_on = [aws_sns_topic_policy.ses_feedback]
}

resource "aws_ses_identity_notification_topic" "site_complaint" {
  identity                 = aws_sesv2_email_identity.site.email_identity
  notification_type        = "Complaint"
  topic_arn                = aws_sns_topic.ses_feedback.arn
  include_original_headers = true

  # SES refuses a topic it may not publish to yet.
  depends_on = [aws_sns_topic_policy.ses_feedback]
}

# Standard (SES can't publish to FIFO), no encryption: the AWS-managed
# key's policy can't let SES in, and a customer key costs ~$1/month, which
# trips the budgets. The message is emailed in plain text anyway.
resource "aws_sns_topic" "ses_feedback" {
  name = "ses-feedback"
}

# Only SES, only for our account and our domain identity (confused-deputy
# protection).
resource "aws_sns_topic_policy" "ses_feedback" {
  arn = aws_sns_topic.ses_feedback.arn
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "AllowSesPublishForRyyvexDomain"
      Effect    = "Allow"
      Principal = { Service = "ses.amazonaws.com" }
      Action    = "sns:Publish"
      Resource  = aws_sns_topic.ses_feedback.arn
      Condition = {
        StringEquals = {
          "AWS:SourceAccount" = local.account_id
          "AWS:SourceArn"     = aws_sesv2_email_identity.site.arn
        }
      }
    }]
  })
}

# Raw JSON by email to the developer. A new address must click the
# confirmation link AWS sends before anything arrives.
resource "aws_sns_topic_subscription" "ses_feedback_email" {
  topic_arn = aws_sns_topic.ses_feedback.arn
  protocol  = "email"
  endpoint  = var.ses_feedback_email
}

# --- The old domain's identity (ADR-092) -------------------------------
# Terraform lets go of it without deleting it: it stays in AWS, unused,
# until R6 deletes it by hand (one delete takes all five settings along).
# These blocks go in the next change here after they are applied.

removed {
  from = aws_sesv2_email_identity.domain

  lifecycle {
    destroy = false
  }
}

removed {
  from = aws_sesv2_email_identity_mail_from_attributes.domain

  lifecycle {
    destroy = false
  }
}

removed {
  from = aws_sesv2_email_identity_feedback_attributes.domain

  lifecycle {
    destroy = false
  }
}

removed {
  from = aws_ses_identity_notification_topic.bounce

  lifecycle {
    destroy = false
  }
}

removed {
  from = aws_ses_identity_notification_topic.complaint

  lifecycle {
    destroy = false
  }
}
