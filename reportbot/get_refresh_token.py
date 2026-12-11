"""One-time, run on your own computer: obtain the Google refresh token.

    python -m reportbot.get_refresh_token path/to/client_secret.json
"""
import sys

from google_auth_oauthlib.flow import InstalledAppFlow

from .google_client import SCOPES


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    flow = InstalledAppFlow.from_client_secrets_file(sys.argv[1], SCOPES)
    creds = flow.run_local_server(port=0, access_type="offline", prompt="consent")
    if not creds.refresh_token:
        print("No refresh token returned. Revoke the app's access in your Google "
              "account and run this again.")
        return 1
    print("\nGOOGLE_CLIENT_ID    =", creds.client_id)
    print("GOOGLE_CLIENT_SECRET=", creds.client_secret)
    print("GOOGLE_REFRESH_TOKEN=", creds.refresh_token)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
