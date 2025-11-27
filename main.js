const fs = require('fs');

/**
 * Validates if an event has the required fields and valid timestamp
 * @param {Object} event - The event to validate
 * @returns {boolean} - True if valid, false otherwise
 */
function isValidEvent(event) {
    if (!event || typeof event !== 'object') {
        return false;
    }
    
    if (!event.service || typeof event.service !== 'string') {
        return false;
    }
    
    if (!event.timestamp || typeof event.timestamp !== 'string') {
        return false;
    }
    
    // Try to parse the timestamp
    const timestamp = new Date(event.timestamp);
    if (isNaN(timestamp.getTime())) {
        return false;
    }
    
    return true;
}

/**
 * Parses and validates events from a JSON file
 * @param {string} filePath - Path to the JSON file
 * @returns {Array} - Array of valid events
 */
function parseEvents(filePath) {
    try {
        const data = fs.readFileSync(filePath, 'utf8');
        const events = JSON.parse(data);
        
        if (!Array.isArray(events)) {
            throw new Error('Events must be an array');
        }
        
        // Filter out malformed events
        return events.filter(isValidEvent);
    } catch (error) {
        console.error(`Error reading events file: ${error.message}`);
        process.exit(1);
    }
}

/**
 * Groups events by service and sorts them chronologically
 * @param {Array} events - Array of valid events
 * @returns {Object} - Object with service names as keys and sorted event arrays as values
 */
function groupAndSortEvents(events) {
    const grouped = {};
    
    for (const event of events) {
        if (!grouped[event.service]) {
            grouped[event.service] = [];
        }
        grouped[event.service].push({
            service: event.service,
            timestamp: new Date(event.timestamp)
        });
    }
    
    // Sort each service's events chronologically
    for (const service in grouped) {
        grouped[service].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    }
    
    return grouped;
}

/**
 * Formats a Date to ISO string without milliseconds
 * @param {Date} date - Date to format
 * @returns {string} - Formatted ISO string (e.g., "2025-08-04T10:03:00Z")
 */
function formatTimestamp(date) {
    const isoString = date.toISOString();
    // Remove milliseconds if present (e.g., "2025-08-04T10:03:00.000Z" -> "2025-08-04T10:03:00Z")
    return isoString.replace(/\.\d{3}Z$/, 'Z');
}

/**
 * Checks if a timestamp is close enough to an expected time (within a small tolerance)
 * @param {Date} actual - Actual timestamp
 * @param {Date} expected - Expected timestamp
 * @param {number} toleranceSeconds - Tolerance in seconds (default: 1 second)
 * @returns {boolean} - True if within tolerance
 */
function isWithinTolerance(actual, expected, toleranceSeconds = 1) {
    const diff = Math.abs(actual.getTime() - expected.getTime());
    return diff <= toleranceSeconds * 1000;
}

/**
 * Finds alerts for a service based on missed heartbeats
 * @param {Array} events - Sorted array of events for a service
 * @param {number} expectedIntervalSeconds - Expected interval between heartbeats in seconds
 * @param {number} allowedMisses - Number of consecutive misses before alerting
 * @returns {Object|null} - Alert object or null if no alert
 */
function findAlertForService(events, expectedIntervalSeconds, allowedMisses) {
    if (events.length === 0) {
        return null;
    }
    
    const baseline = events[0].timestamp;
    const intervalMs = expectedIntervalSeconds * 1000;
    
    // Track which expected heartbeats we've received
    const receivedHeartbeats = new Set();
    
    // Mark received heartbeats
    for (const event of events) {
        const timeSinceBaseline = event.timestamp.getTime() - baseline.getTime();
        const expectedIndex = Math.round(timeSinceBaseline / intervalMs);
        
        // Check if this event is close to an expected heartbeat time
        const expectedTime = new Date(baseline.getTime() + expectedIndex * intervalMs);
        if (isWithinTolerance(event.timestamp, expectedTime)) {
            receivedHeartbeats.add(expectedIndex);
        }
    }
    
    // Find the maximum expected index we should check
    const lastEvent = events[events.length - 1];
    const lastTimeSinceBaseline = lastEvent.timestamp.getTime() - baseline.getTime();
    const maxExpectedIndex = Math.floor(lastTimeSinceBaseline / intervalMs);
    
    // Check for consecutive misses
    let consecutiveMisses = 0;
    let firstMissIndex = null;
    
    // Start checking from index 1 (index 0 is the baseline, which we know exists)
    for (let i = 1; i <= maxExpectedIndex; i++) {
        if (!receivedHeartbeats.has(i)) {
            if (consecutiveMisses === 0) {
                firstMissIndex = i;
            }
            consecutiveMisses++;
            
            if (consecutiveMisses >= allowedMisses) {
                // Calculate the alert time (time of the first consecutive miss)
                const alertTime = new Date(baseline.getTime() + firstMissIndex * intervalMs);
                return {
                    service: events[0].service,
                    alert_at: formatTimestamp(alertTime)
                };
            }
        } else {
            // Reset consecutive misses if we received a heartbeat
            consecutiveMisses = 0;
            firstMissIndex = null;
        }
    }
    
    return null;
}

/**
 * Main function to process events and find alerts
 * @param {string} eventsFilePath - Path to the events JSON file
 * @param {number} expectedIntervalSeconds - Expected interval between heartbeats
 * @param {number} allowedMisses - Number of consecutive misses before alerting
 * @returns {Array} - Array of alert objects
 */
function processHeartbeats(eventsFilePath, expectedIntervalSeconds, allowedMisses) {
    // Parse and validate events
    const events = parseEvents(eventsFilePath);
    
    // Group by service and sort chronologically
    const groupedEvents = groupAndSortEvents(events);
    
    // Find alerts for each service
    const alerts = [];
    for (const service in groupedEvents) {
        const alert = findAlertForService(
            groupedEvents[service],
            expectedIntervalSeconds,
            allowedMisses
        );
        if (alert) {
            alerts.push(alert);
        }
    }
    
    return alerts;
}

// Main execution
if (require.main === module) {
    const args = process.argv.slice(2);
    
    if (args.length < 3) {
        console.error('Usage: node main.js <events_file> <expected_interval_seconds> <allowed_misses>');
        process.exit(1);
    }
    
    const eventsFile = args[0];
    const expectedIntervalSeconds = parseInt(args[1], 10);
    const allowedMisses = parseInt(args[2], 10);
    
    if (isNaN(expectedIntervalSeconds) || isNaN(allowedMisses)) {
        console.error('Error: expected_interval_seconds and allowed_misses must be numbers');
        process.exit(1);
    }
    
    const alerts = processHeartbeats(eventsFile, expectedIntervalSeconds, allowedMisses);
    console.log(JSON.stringify(alerts, null, 2));
}

module.exports = {
    processHeartbeats,
    isValidEvent,
    parseEvents,
    groupAndSortEvents,
    findAlertForService
};

