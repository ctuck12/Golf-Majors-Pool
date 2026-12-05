// Apple's "Universal Links" file: lets the iPhone app open golfmajorspool.com links (the link in
// commissioners' texts) instead of Safari, once the app is built with the Associated Domains
// entitlement (ios/App/App/App.entitlements). Apple fetches it from
// https://golfmajorspool.com/.well-known/apple-app-site-association, as JSON with no redirect.
const APP_ID = 'TRM6873C5F.com.golfmajorspool.app';

export function GET() {
  return Response.json(
    {
      applinks: {
        details: [
          {
            appIDs: [APP_ID],
            components: [
              { '/': '/download', comment: 'The link in pool texts: opens the pick list' },
              { '/': '/download/*' },
              { '/': '/picks', comment: 'Opens the pick list' },
              { '/': '/picks/*' },
            ],
          },
        ],
      },
    },
    { headers: { 'Cache-Control': 'public, max-age=3600' } },
  );
}
