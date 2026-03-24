const mqtt = require('mqtt');

// Connect to the local MQTT Embedded Broker
const client  = mqtt.connect('mqtt://localhost:1883', { clientId: 'Simulator_Node' });

client.on('connect', function () {
  console.log('Simulator connected to MQTT broker!');
  
  // Publish Artificial LWT manually to indicate Online
  client.publish('device/status', 'online', { retain: true });
  
  // Every 2 seconds, publish pseudo-random sensor values
  setInterval(() => {
    const temp = (25 + Math.random() * 5).toFixed(2);
    const hum = (50 + Math.random() * 15).toFixed(2);
    const light = (300 + Math.random() * 500).toFixed(1); // 300 - 800 lux
    
    client.publish('sensor/temperature', temp);
    client.publish('sensor/humidity', hum);
    client.publish('sensor/light', light);
    
    console.log(`[Publish] Temp: ${temp} | Hum: ${hum} | Light: ${light}lx`);
  }, 2000);
});

// Catch script termination and publish offline
process.on('SIGINT', () => {
    client.publish('device/status', 'offline', { retain: true }, () => {
        console.log('Published offline status, exiting...');
        process.exit();
    });
});
