const assert = require('assert');
const fs = require('fs');
const { processHeartbeats, isValidEvent, findAlertForService } = require('./main');

/**
 * Test case 1: Working alert case (3 consecutive misses)
 */
function testWorkingAlertCase() {
    console.log('Running test: Working alert case...');
    
    const testEvents = [
        { service: "email", timestamp: "2025-08-04T10:00:00Z" },
        { service: "email", timestamp: "2025-08-04T10:01:00Z" },
        { service: "email", timestamp: "2025-08-04T10:02:00Z" },
        // Missing: 10:03, 10:04, 10:05 (3 consecutive misses)
        { service: "email", timestamp: "2025-08-04T10:06:00Z" }
    ];
    
    // Write test events to a temporary file
    const testFile = 'test_events_1.json';
    fs.writeFileSync(testFile, JSON.stringify(testEvents));
    
    const alerts = processHeartbeats(testFile, 60, 3);
    
    assert(alerts.length === 1, 'Should have exactly one alert');
    assert(alerts[0].service === 'email', 'Alert should be for email service');
    assert(alerts[0].alert_at === '2025-08-04T10:03:00Z', 
        `Expected alert at 2025-08-04T10:03:00Z, got ${alerts[0].alert_at}`);
    
    // Cleanup
    fs.unlinkSync(testFile);
    
    console.log('✓ Working alert case passed');
}

/**
 * Test case 2: Near-miss case (only 2 misses, no alert)
 */
function testNearMissCase() {
    console.log('Running test: Near-miss case...');
    
    const testEvents = [
        { service: "sms", timestamp: "2025-08-04T10:00:00Z" },
        { service: "sms", timestamp: "2025-08-04T10:01:00Z" },
        // Missing: 10:02, 10:03 (only 2 consecutive misses)
        { service: "sms", timestamp: "2025-08-04T10:04:00Z" }
    ];
    
    const testFile = 'test_events_2.json';
    fs.writeFileSync(testFile, JSON.stringify(testEvents));
    
    const alerts = processHeartbeats(testFile, 60, 3);
    
    assert(alerts.length === 0, 'Should have no alerts (only 2 misses)');
    
    // Cleanup
    fs.unlinkSync(testFile);
    
    console.log('✓ Near-miss case passed');
}

/**
 * Test case 3: Unordered input (events not in chronological order)
 */
function testUnorderedInput() {
    console.log('Running test: Unordered input...');
    
    const testEvents = [
        { service: "push", timestamp: "2025-08-04T10:07:00Z" },
        { service: "push", timestamp: "2025-08-04T10:01:00Z" },
        { service: "push", timestamp: "2025-08-04T10:03:00Z" },
        { service: "push", timestamp: "2025-08-04T10:00:00Z" },
        { service: "push", timestamp: "2025-08-04T10:02:00Z" }
        // Missing: 10:04, 10:05, 10:06 (3 consecutive misses)
    ];
    
    const testFile = 'test_events_3.json';
    fs.writeFileSync(testFile, JSON.stringify(testEvents));
    
    const alerts = processHeartbeats(testFile, 60, 3);
    
    assert(alerts.length === 1, 'Should have exactly one alert');
    assert(alerts[0].service === 'push', 'Alert should be for push service');
    assert(alerts[0].alert_at === '2025-08-04T10:04:00Z',
        `Expected alert at 2025-08-04T10:04:00Z, got ${alerts[0].alert_at}`);
    
    // Cleanup
    fs.unlinkSync(testFile);
    
    console.log('✓ Unordered input test passed');
}

/**
 * Test case 4: Malformed events (missing fields, invalid timestamps)
 */
function testMalformedEvents() {
    console.log('Running test: Malformed events...');
    
    const testEvents = [
        { service: "email", timestamp: "2025-08-04T10:00:00Z" },
        { service: "email" }, // Missing timestamp
        { timestamp: "2025-08-04T10:01:00Z" }, // Missing service
        { service: "email", timestamp: "not-a-real-timestamp" }, // Invalid timestamp
        { service: "email", timestamp: "2025-08-04T10:02:00Z" },
        // Missing: 10:03, 10:04, 10:05 (3 consecutive misses)
        { service: "email", timestamp: "2025-08-04T10:06:00Z" }
    ];
    
    const testFile = 'test_events_4.json';
    fs.writeFileSync(testFile, JSON.stringify(testEvents));
    
    const alerts = processHeartbeats(testFile, 60, 3);
    
    // Should still detect the alert despite malformed events
    assert(alerts.length === 1, 'Should have exactly one alert');
    assert(alerts[0].service === 'email', 'Alert should be for email service');
    assert(alerts[0].alert_at === '2025-08-04T10:03:00Z',
        `Expected alert at 2025-08-04T10:03:00Z, got ${alerts[0].alert_at}`);
    
    // Cleanup
    fs.unlinkSync(testFile);
    
    console.log('✓ Malformed events test passed');
}

/**
 * Test case 5: Multiple services with different alert patterns
 */
function testMultipleServices() {
    console.log('Running test: Multiple services...');
    
    const testEvents = [
        { service: "service1", timestamp: "2025-08-04T10:00:00Z" },
        { service: "service1", timestamp: "2025-08-04T10:01:00Z" },
        // Missing: 10:02, 10:03, 10:04 (3 consecutive misses for service1)
        { service: "service1", timestamp: "2025-08-04T10:05:00Z" },
        
        { service: "service2", timestamp: "2025-08-04T10:00:00Z" },
        { service: "service2", timestamp: "2025-08-04T10:01:00Z" },
        { service: "service2", timestamp: "2025-08-04T10:02:00Z" },
        // service2 has no misses
    ];
    
    const testFile = 'test_events_5.json';
    fs.writeFileSync(testFile, JSON.stringify(testEvents));
    
    const alerts = processHeartbeats(testFile, 60, 3);
    
    assert(alerts.length === 1, 'Should have exactly one alert');
    assert(alerts[0].service === 'service1', 'Alert should be for service1');
    
    // Cleanup
    fs.unlinkSync(testFile);
    
    console.log('✓ Multiple services test passed');
}

/**
 * Test case 6: Edge case - no events
 */
function testNoEvents() {
    console.log('Running test: No events...');
    
    const testEvents = [];
    
    const testFile = 'test_events_6.json';
    fs.writeFileSync(testFile, JSON.stringify(testEvents));
    
    const alerts = processHeartbeats(testFile, 60, 3);
    
    assert(alerts.length === 0, 'Should have no alerts with no events');
    
    // Cleanup
    fs.unlinkSync(testFile);
    
    console.log('✓ No events test passed');
}

/**
 * Test case 7: Edge case - all events received (no misses)
 */
function testNoMisses() {
    console.log('Running test: No misses...');
    
    const testEvents = [
        { service: "email", timestamp: "2025-08-04T10:00:00Z" },
        { service: "email", timestamp: "2025-08-04T10:01:00Z" },
        { service: "email", timestamp: "2025-08-04T10:02:00Z" },
        { service: "email", timestamp: "2025-08-04T10:03:00Z" },
        { service: "email", timestamp: "2025-08-04T10:04:00Z" }
    ];
    
    const testFile = 'test_events_7.json';
    fs.writeFileSync(testFile, JSON.stringify(testEvents));
    
    const alerts = processHeartbeats(testFile, 60, 3);
    
    assert(alerts.length === 0, 'Should have no alerts when all heartbeats are received');
    
    // Cleanup
    fs.unlinkSync(testFile);
    
    console.log('✓ No misses test passed');
}

/**
 * Test isValidEvent function directly
 */
function testIsValidEvent() {
    console.log('Running test: isValidEvent function...');
    
    assert(isValidEvent({ service: "test", timestamp: "2025-08-04T10:00:00Z" }) === true,
        'Valid event should pass');
    assert(isValidEvent({ service: "test" }) === false,
        'Event without timestamp should fail');
    assert(isValidEvent({ timestamp: "2025-08-04T10:00:00Z" }) === false,
        'Event without service should fail');
    assert(isValidEvent({ service: "test", timestamp: "invalid" }) === false,
        'Event with invalid timestamp should fail');
    assert(isValidEvent(null) === false,
        'Null event should fail');
    assert(isValidEvent(undefined) === false,
        'Undefined event should fail');
    
    console.log('✓ isValidEvent function test passed');
}

// Run all tests
function runAllTests() {
    console.log('='.repeat(50));
    console.log('Running Heartbeat Monitoring System Tests');
    console.log('='.repeat(50));
    console.log();
    
    try {
        testIsValidEvent();
        testWorkingAlertCase();
        testNearMissCase();
        testUnorderedInput();
        testMalformedEvents();
        testMultipleServices();
        testNoEvents();
        testNoMisses();
        
        console.log();
        console.log('='.repeat(50));
        console.log('All tests passed! ✓');
        console.log('='.repeat(50));
    } catch (error) {
        console.error();
        console.error('='.repeat(50));
        console.error('Test failed:', error.message);
        console.error('='.repeat(50));
        process.exit(1);
    }
}

if (require.main === module) {
    runAllTests();
}

module.exports = {
    testWorkingAlertCase,
    testNearMissCase,
    testUnorderedInput,
    testMalformedEvents
};

