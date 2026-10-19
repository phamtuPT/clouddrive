# Module auth — T02b. Cần dựng:
#   - aws_cognito_user_pool (email có mã xác thực) + domain Hosted UI
#   - aws_cognito_identity_provider Google (ánh xạ email, email_verified)
#   - aws_cognito_user_pool_client (code flow, callback = web origin + localhost:5173)
#   - gắn trigger pre_sign_up = clouddrive-{env}-cognito-presignup
