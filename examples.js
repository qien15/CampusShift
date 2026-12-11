const campusExamples = [
  ['event','Weekend Event Assistant','Events','Johor Bahru','City Square entrance',0,'10:00','16:00',12,1,'Welcome guests and help at registration.'],
  ['cafe','Cafe Crew','Food & Beverage','Skudai','Front counter',0,'15:00','21:00',10,3,'Take orders and serve drinks.'],
  ['promo','Brand Promoter','Retail','Johor Bahru','Information desk',0,'08:00','14:00',15,2,'Introduce products and support the pop-up booth.'],
  ['books','Book Fair Assistant','Retail','Skudai','Hall entrance',0,'10:00','16:00',12,3,'Help visitors find books and restock display tables.'],
  ['registration','Registration Crew','Events','Mount Austin','Registration desk',0,'09:00','13:00',14,2,'Check guest names and prepare event badges.'],
  ['tea','Tea Counter Assistant','Food & Beverage','Taman Molek','Beverage kiosk',-1,'18:00','21:00',12,2,'Prepare takeaway orders and organise the pickup counter.'],
  ['library','Library Shelving Assistant','Education','Kulai','Library reception',2,'09:00','13:00',11,1,'Sort returned books and help visitors locate shelves.'],
  ['market','Market Booth Assistant','Retail','Iskandar Puteri','Market information booth',1,'10:00','15:00',13,3,'Set up displays and help shoppers with purchases.'],
  ['media','Social Media Assistant','Marketing','Johor Bahru','Studio reception',7,'11:00','15:00',16,1,'Photograph product displays and draft short captions.'],
  ['score','Sports Day Scorekeeper','Events','Tebrau','Sports hall desk',7,'09:00','14:00',14,4,'Record scores and direct participants to their courts.'],
  ['bakery','Bakery Counter Crew','Food & Beverage','Bukit Indah','Bakery counter',6,'17:30','21:00',12,2,'Pack pastries, label takeaway bags and assist at the counter.'],
  ['art','Art Workshop Assistant','Education','Permas Jaya','Activity room',8,'13:00','17:00',15,2,'Arrange materials and help participants during the workshop.'],
  ['stock','Inventory Assistant','Retail','Senai','Shop reception',3,'10:00','16:00',13,3,'Count stock and update the inventory checklist.']
].map(([id,title,type,location,address,offset,start,end,rate,capacity,description]) =>
  ({id:'example-'+id,title,type,location,address,offset,start,end,rate,capacity,description,closed:false}));

function exampleDate(offset, now = new Date()) {
  const day = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kuala_Lumpur'}).format(now);
  const date = new Date(day+'T00:00:00Z');
  // Anchor on a Saturday whose preceding Friday is still in the future.
  date.setUTCDate(date.getUTCDate()+2);
  date.setUTCDate(date.getUTCDate()+(6-date.getUTCDay()+7)%7+offset);
  return date.toISOString().slice(0,10);
}

function matchesShiftFilters(shift, filters) {
  // Compare Malaysia wall-clock values independently of the viewer's timezone.
  const localStamp = timestamp => new Date(timestamp.toMillis() + 8 * 3600000).toISOString();
  const start = localStamp(shift.start);
  const end = localStamp(shift.end);
  return (!filters.location || filters.location === shift.location) &&
    (!filters.date || filters.date === start.slice(0, 10)) &&
    (!filters.from || start.slice(11,16) >= filters.from) &&
    (!filters.until || end.slice(11,16) <= filters.until) && shift.rate >= filters.rate;
}
