const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {initializeApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
initializeApp();
const db=getFirestore();
exports.updateBooking=onCall({region:'asia-southeast1'},async request=>{
  const uid=request.auth?.uid;
  if(!uid) throw new HttpsError('unauthenticated','Sign in first.');
  const {applicationId,action}=request.data || {};
  if(typeof applicationId!=='string' || !applicationId || applicationId.includes('/') ||
     !['confirm','cancel'].includes(action)) throw new HttpsError('invalid-argument','Invalid booking.');
  const appRef=db.collection('applications').doc(applicationId);
  return db.runTransaction(async transaction=>{
    const application=(await transaction.get(appRef)).data();
    if(!application) throw new HttpsError('not-found','Application unavailable.');
    const shiftRef=db.collection('shifts').doc(application.shiftId);
    const shift=(await transaction.get(shiftRef)).data();
    if(!shift || shift.owner!==application.owner) throw new HttpsError('failed-precondition','Shift unavailable.');
    const confirming=action==='confirm';
    if(confirming){
      const role=(await transaction.get(db.collection('profiles').doc(uid))).data()?.role;
      const staff=db.collection('companies').doc(shift.owner).collection('staff').doc(uid);
      if(role!=='employer' || (uid!==shift.owner && !(await transaction.get(staff)).exists))
        throw new HttpsError('permission-denied','Open your own company workspace.');
    }else if(uid!==application.student) throw new HttpsError('permission-denied','Open your own application.');
    const next=confirming?'Confirmed':'Cancelled';
    if(application.status===next) return {status:next};
    if(shift.start.toMillis()<=Date.now() || application.status!==(confirming?'Pending':'Confirmed'))
      throw new HttpsError('failed-precondition','This booking has changed or has started.');
    // Every confirmation/cancellation for one student contends on the same document,
    // including the first transaction for a student with existing confirmed bookings.
    const guard=db.collection('bookingRevisions').doc(application.student);
    const rev=(await transaction.get(guard)).data()?.revision || 0;
    if(confirming){
      if(shift.closed || shift.filled>=shift.capacity) throw new HttpsError('failed-precondition','No openings remain.');
      const history=await transaction.get(db.collection('applications').where('student','==',application.student));
      for(const row of history.docs){
        const other=row.data();
        if(other.status!=='Confirmed') continue;
        const booked=(await transaction.get(db.collection('shifts').doc(other.shiftId))).data();
        if(booked && booked.start.toMillis()<shift.end.toMillis() && shift.start.toMillis()<booked.end.toMillis())
          throw new HttpsError('failed-precondition','This student already has a confirmed shift at this time.');
      }
    }else if(shift.filled<1) throw new HttpsError('failed-precondition','The roster needs review.');
    transaction.set(guard,{revision:rev+1});
    transaction.update(shiftRef,confirming?{filled:shift.filled+1,lastConfirmation:applicationId}:{filled:shift.filled-1});
    transaction.update(appRef,{status:next});
    return {status:next};
  });
});
