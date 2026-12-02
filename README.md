# CampusShift

The updated cloud workspace opens at http://localhost:8000/. To run the cloud workspace, copy your Firebase Web App configuration into
`public/firebase-config.js`. In your Firebase project, enable Email/Password
sign-in and create the default Firestore database, then publish the included
`firestore.rules`. The local demo works without Firebase.

## Start on Windows

Stop the old server with Ctrl+C. Extract the ZIP, open the CampusShift folder,
double-click Start-CampusShift.cmd, and open http://localhost:8000/. Keep the
server window open. If the browser still shows the old page, press Ctrl+F5.

The local demo remains available at http://localhost:8000/demo.html.

## Walk through the pilot

- Create one employer and two student test accounts in separate browser profiles
  or private sessions. Pick the account type on the first sign-in.
- In the employer workspace, publish a future shift with one opening. Apply from
  both student accounts. Each student sees their own application and status.
- To try two staff members at once, create a second **Employer / staff** account.
  Copy its account ID into the owner workspace's **Staff account ID** field and
  click **Add staff member**. From the staff account, enter the owner's account
  ID in **Company workspace ID**. Either account can now review applications for
  this company.
- In the two employer sessions, attempt to confirm different applicants for the
  last opening. At most one confirmation can commit. The other applicant remains
  pending and can still be declined. Students see their updates in **My applications**.
- The owner can revoke staff access using **Remove staff member** and the same ID.

## Scope

The cloud pilot covers accounts, publishing/closing shifts, applicant review and
cross-device synchronization. Applicants can cancel a pending application.
The local demo retains its availability matching and shift editing workflow.
The cloud pilot does not use availability matching when making confirmations.
Use fictitious test data for the pilot. Employer role selection is self-service
and does not verify company identity. Staff membership only grants access to the
workspace whose owner added the account.

Cloud Firestore rules pair the confirmation and the available slot update.
The application cannot be confirmed independently from the shift counter. The
browser transaction retries concurrent writes and checks the updated slot count.
