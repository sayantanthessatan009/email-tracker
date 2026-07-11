// Test script - run with: node test-tracking.js
const API_URL = 'https://files-red-beta.vercel.app'; // put your actual URL;

async function test() {
  console.log('🧪 Testing Email Tracking API...\n');
  
  // Test 1: Create tracking
  console.log('1. Creating tracking record...');
  const createRes = await fetch(`${API_URL}/api/create`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      recipient: 'test@example.com',
      subject: 'Test Email Subject'
    })
  });
  
  if (!createRes.ok) {
    console.error('❌ Create failed:', await createRes.text());
    return;
  }
  
  const { tracking_id, pixelUrl, pixel_html } = await createRes.json();
  console.log('✅ Created tracking ID:', tracking_id);
  console.log('   Pixel URL:', pixelUrl);
  
  // Test 2: Check pixel loads
  console.log('\n2. Testing pixel load...');
  const pixelRes = await fetch(pixelUrl);
  if (pixelRes.status === 200 && pixelRes.headers.get('content-type')?.includes('image/gif')) {
    console.log('✅ Pixel loads correctly (200, image/gif)');
  } else {
    console.error('❌ Pixel failed:', pixelRes.status);
  }
  
  // Test 3: Simulate multiple opens
  console.log('\n3. Simulating 3 email opens...');
  for (let i = 0; i < 3; i++) {
    await fetch(pixelUrl);
    await new Promise(r => setTimeout(r, 100));
  }
  console.log('✅ Sent 3 open requests');
  
  // Test 4: Verify in Supabase
  console.log('\n4. Check Supabase for:');
  console.log(`   - email_tracking record: ${tracking_id}`);
  console.log(`   - open_count should be: 3`);
  console.log(`   - email_open_events should have: 3 rows`);
  
  console.log('\n✨ Test complete!');
  console.log('\nPixel HTML for email:');
  console.log(pixel_html);
}

test().catch(console.error);