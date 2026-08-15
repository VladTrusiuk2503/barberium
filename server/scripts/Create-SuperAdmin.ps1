# SuperAdmin is created automatically on server startup when configured.
#
# Render.com environment variables:
#   Super__Login    → email for /login
#   Super__Password → password
#
# Local (appsettings.local.json):
#   Super:Login / Super:Password  OR  SuperAdmin:Email / SuperAdmin:Password

Write-Host @"

SuperAdmin setup
================

Render.com
----------
Add Environment Variables (Dashboard → your service → Environment):

  Super__Login     = admin@yourdomain.com
  Super__Password  = <strong-password>

Redeploy or restart the service. On startup the SuperAdmin user is created/updated.

Local development
-----------------
server/appsettings.local.json:

  ""Super"": {
    ""Login"": ""admin@yourdomain.com"",
    ""Password"": ""<strong-password>""
  }

Then: dotnet run → /login → /superadmin

"@
