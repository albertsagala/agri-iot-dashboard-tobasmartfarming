#include <WiFi.h>
#include <PubSubClient.h>
#include <Wire.h>
#include <DHT.h>
#include <BH1750.h>

// WiFi Configuration
const char* ssid = "Raleigh";
const char* password = "88FONTANA88";

// Gunakan Cloud MQTT Broker Publik (Tanpa perlu atur Windows Firewall!)
const char* mqtt_server = "broker.hivemq.com"; 
const int mqtt_port = 1883;

// Pin Definitions
#define DHTPIN   21
#define DHTTYPE  DHT22
#define SDA_PIN  18
#define SCL_PIN  19

// Global Objects
WiFiClient espClient;
PubSubClient client(espClient);
DHT dht(DHTPIN, DHTTYPE);
BH1750 lightMeter;

long lastMsg = 0;
String clientId = "ESP32_IoT_Node_" + String(random(0xffff), HEX);

// Prefix Unik agar tidak bertabrakan dengan pengguna HiveMQ lain
String prefix = "antigrafity_iot_dashboard_123/";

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
  Serial.print("IP address: ");
  Serial.println(WiFi.localIP());
}

void reconnect() {
  while (!client.connected()) {
    Serial.print("Attempting MQTT connection to HiveMQ Cloud...");
    
    // Sambungkan dengan LWT (Last Will and Testament) "offline"
    String lwtTopic = prefix + "device/status";
    if (client.connect(clientId.c_str(), "", "", lwtTopic.c_str(), 0, true, "offline")) {
      Serial.println("connected!");
      // Kirim status "online" saat berhasil tersambung
      client.publish(lwtTopic.c_str(), "online", true);
    } else {
      Serial.print("failed, rc=");
      Serial.print(client.state());
      Serial.println(" try again in 5 seconds");
      delay(5000);
    }
  }
}

void setup() {
  Serial.begin(115200);
  
  dht.begin();
  
  Wire.begin(SDA_PIN, SCL_PIN);
  if (lightMeter.begin(BH1750::CONTINUOUS_HIGH_RES_MODE)) {
    Serial.println(F("BH1750 Advanced begin"));
  } else {
    Serial.println(F("Error initialising BH1750"));
  }

  setup_wifi();
  
  client.setServer(mqtt_server, mqtt_port);
}

void loop() {
  if (!client.connected()) {
    reconnect();
  }
  client.loop();

  long now = millis();
  if (now - lastMsg > 2000) {
    lastMsg = now;
    
    float hum = dht.readHumidity();
    float temp = dht.readTemperature();
    float lux = lightMeter.readLightLevel();

    if (isnan(hum) || isnan(temp)) {
      Serial.println("Failed to read from DHT sensor!");
    } else {
      char tempString[8];
      char humString[8];
      char luxString[8];
      dtostrf(temp, 1, 2, tempString);
      dtostrf(hum, 1, 2, humString);
      dtostrf(lux, 1, 1, luxString);
      
      Serial.print("Pub: Temp: ");
      Serial.print(tempString);
      Serial.print(" | Hum: ");
      Serial.print(humString);
      Serial.print(" | Light: ");
      Serial.println(luxString);
      
      // Publish menggunakan awalan prefix
      String tTemp = prefix + "sensor/temperature";
      String tHum = prefix + "sensor/humidity";
      String tLight = prefix + "sensor/light";
      
      client.publish(tTemp.c_str(), tempString);
      client.publish(tHum.c_str(), humString);
      client.publish(tLight.c_str(), luxString);
    }
  }
}
