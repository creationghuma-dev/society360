const url = 'https://script.google.com/macros/s/AKfycbxs7T3YDMepdzcIxgpEBJ5g-XdvIU4k9CO42KTX2yF0xS6U8pzs26Sg-KNTHuQV74DU/exec';

async function testAll() {
  const adminToken = 'mock-token-admin-uid';

  const actions = [
    'getBuildings',
    'getFlats',
    'getOwners',
    'getVendors',
    'getMaintenance',
    'getAMC',
    'getDashboardSummary'
  ];

  for (const action of actions) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action,
          token: adminToken,
          data: {}
        }),
        redirect: 'follow'
      });
      const json = await res.json();
      console.log(`Action [${action}]: Status ${res.status}, Success: ${json.success}, Result:`, Array.isArray(json.data) ? `Array(${json.data.length})` : json.data);
    } catch (err) {
      console.error(`Action [${action}] failed:`, err.message);
    }
  }
}

testAll();
