#include <WiFi.h>
#include <PubSubClient.h>
#include <Wire.h>
#include <DHT.h>
#include <BH1750.h>

// WiFi Configuration
const char* ssid = "Raleigh";
const char* password = "88FONTANA88";

// Gunakan Cloud MQTT Broker Publik
const char* mqtt_server = "broker.hivemq.com"; 
const int mqtt_port = 1883;

// ======= PIN DEFINITIONS =======
#define DHTPIN       21     // Sensor Suhu & Kelembapan
#define DHTTYPE      DHT22 
#define SDA_PIN      18     // Sensor Cahaya (I2C)
#define SCL_PIN      19    
#define RELAY_POMPA  22     // Modul Relay Channel 1 (Pompa Irigasi)
#define RELAY_LAMPU  23     // Modul Relay Channel 2 (Lampu Pemanas)

// Global Objects
WiFiClient espClient;
PubSubClient client(espClient);
DHT dht(DHTPIN, DHTTYPE);
BH1750 lightMeter;

long lastMsg = 0;
String clientId = "ESP32_IoT_Node_" + String(random(0xffff), HEX);
String prefix = "antigrafity_iot_dashboard_123/"; // Pastikan sama dengan Node.js

void setup_wifi() {
  delay(10);
  Serial.println();
  Serial.print("Connecting to ");
  Serial.println(ssid);
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWiFi connected");
}

// ==== CALLBACK fungsi untuk menangkap perintah dari Dashboard ====
void callback(char* topic, byte* payload, unsigned int length) {
  String incomingTopic = String(topic);
  String msg;
  for (int i = 0; i < length; i++) { msg += (char)payload[i]; }
  
  Serial.println("Perintah Masuk dari Dashboard: " + incomingTopic + " -> " + msg);

  if (incomingTopic == prefix + "control/pompa") {
    digitalWrite(RELAY_POMPA, msg == "ON" ? HIGH : LOW); // Sesuaikan Active-Low/High relay Anda
  }
  else if (incomingTopic == prefix + "control/lampu") {
    digitalWrite(RELAY_LAMPU, msg == "ON" ? HIGH : LOW);
  }
}

void reconnect() {
  while (!client.connected()) {
    Serial.print("Attempting MQTT connection...");
    String lwtTopic = prefix + "device/status";
    if (client.connect(clientId.c_str(), "", "", lwtTopic.c_str(), 0, true, "offline")) {
      Serial.println("connected!");
      client.publish(lwtTopic.c_str(), "online", true);
      
      // Langganan (Subscribe) ke Topik Kendali Alat (Relay)
      String subControl = prefix + "control/#";
      client.subscribe(subControl.c_str());
    } else {
      Serial.print("failed, rc=");
      Serial.print(client.state());
      delay(5000);
    }
  }
}

void setup() {
  Serial.begin(115200);
  
  // Konfigurasi Pin Relay
  pinMode(RELAY_POMPA, OUTPUT);
  pinMode(RELAY_LAMPU, OUTPUT);
  digitalWrite(RELAY_POMPA, LOW); // Matikan saat baru menyala
  digitalWrite(RELAY_LAMPU, LOW);
  
  dht.begin();
  Wire.begin(SDA_PIN, SCL_PIN);
  if (lightMeter.begin(BH1750::CONTINUOUS_HIGH_RES_MODE)) {
    Serial.println(F("BH1750 Advanced begin"));
  }
  
  setup_wifi();
  
  client.setServer(mqtt_server, mqtt_port);
  client.setCallback(callback); // Aktifkan pendengar IoT
}

void loop() {
  if (!client.connected()) {
    reconnect();
  }
  client.loop();

  long now = millis();
  if (now - lastMsg > 2000) { // Kirim data Sensor setiap 2 Detik
    lastMsg = now;
    
    float hum = dht.readHumidity();
    float temp = dht.readTemperature();
    float lux = lightMeter.readLightLevel();

    if (!isnan(hum) && !isnan(temp)) {
      char tempString[8], humString[8], luxString[8];
      dtostrf(temp, 1, 2, tempString);
      dtostrf(hum, 1, 2, humString);
      dtostrf(lux, 1, 1, luxString);
      
      String tTemp = prefix + "sensor/temperature";
      String tHum = prefix + "sensor/humidity";
      String tLight = prefix + "sensor/light";
      
      client.publish(tTemp.c_str(), tempString);
      client.publish(tHum.c_str(), humString);
      client.publish(tLight.c_str(), luxString);
    }
  }
}
