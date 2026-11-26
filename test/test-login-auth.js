const authService = require('../backend/services/authService');

async function test() {
  console.log('Testing App Admin Login...');

  // Test 1: Successful login with ID 'admin'
  const res1 = await authService.login('admin', 'Admin@360');
  console.log('Login with ID "admin":', res1.success ? 'SUCCESS' : 'FAILED', res1.user ? res1.user.Name : res1.message);

  // Test 2: Successful login with email 'admin@society360.com'
  const res2 = await authService.login('admin@society360.com', 'Admin@360');
  console.log('Login with email:', res2.success ? 'SUCCESS' : 'FAILED', res2.user ? res2.user.Email : res2.message);

  // Test 3: Failed login with invalid password
  const res3 = await authService.login('admin', 'WrongPass123');
  console.log('Login with wrong password:', !res3.success ? 'REJECTED_AS_EXPECTED' : 'UNEXPECTED_SUCCESS', res3.message);

  // Test 4: Failed login with empty password
  const res4 = await authService.login('admin', '');
  console.log('Login with empty password:', !res4.success ? 'REJECTED_AS_EXPECTED' : 'UNEXPECTED_SUCCESS', res4.message);

  // Test 5: Verify Token works for API requests
  const tokenVerify = await authService.verifyToken(res1.token);
  console.log('Verify session token:', tokenVerify.valid ? 'VALID_TOKEN' : 'INVALID_TOKEN', tokenVerify.user?.Role);

  // Test roles
  const g = await authService.login('guard@society360.local');
  console.log('Guard login:', g.success, g.token, g.user?.Role);
  const gv = await authService.verifyToken(g.token);
  console.log('Guard token verify:', gv.valid, gv.user?.Role);

  // Test 6: HTTP Live Server verification
  const http = require('http');
  function postHttp(body) {
    return new Promise(resolve => {
      const req = http.request({
        hostname: '127.0.0.1',
        port: 3000,
        path: '/api/auth/login',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      }, res => {
        let d = '';
        res.on('data', c => d += c);
        res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(d) }));
      });
      req.write(JSON.stringify(body));
      req.end();
    });
  }

  const httpGood = await postHttp({ identifier: 'admin', password: 'Admin@360' });
  console.log('Live HTTP Login with Admin@360:', httpGood.status === 200 ? 'SUCCESS' : 'FAILED', httpGood.body.data?.user?.Name);

  const httpBad = await postHttp({ identifier: 'admin', password: 'IncorrectPassword' });
  console.log('Live HTTP Login with Wrong Password:', httpBad.status === 401 ? 'REJECTED_AS_EXPECTED' : 'UNEXPECTED_STATUS', httpBad.body.message);

  if (res1.success && res2.success && !res3.success && !res4.success && tokenVerify.valid && httpGood.status === 200 && httpBad.status === 401) {
    console.log('\n>>> ALL AUTHENTICATION AND LIVE HTTP TESTS PASSED PERFECTLY! <<<');
  } else {
    console.error('Some tests failed!');
    process.exit(1);
  }
}

test().catch(err => {
  console.error(err);
  process.exit(1);
});
