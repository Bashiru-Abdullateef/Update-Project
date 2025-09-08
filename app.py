from flask import Flask, render_template, request, jsonify
from zapv2 import ZAPv2
import time
import os
from urllib.parse import urlparse

app = Flask(__name__)

# ZAP configuration
ZAP_API_KEY = os.getenv('ZAP_API_KEY', '3p36m6gd3p3uhra3ohuv20o11s')
ZAP_ADDRESS = 'localhost'
ZAP_PORT = '8080'

zap = ZAPv2(
    apikey=ZAP_API_KEY,
    proxies={
        'http': f'http://{ZAP_ADDRESS}:{ZAP_PORT}',
        'https': f'http://{ZAP_ADDRESS}:{ZAP_PORT}'
    }
)

# Store scan IDs and target URL
scan_state = {
    "target_url": "",
    "spider_id": None,
    "ascan_id": None
}

@app.route('/')
def index():
    return render_template('index.html')


# Start Spider Scan
@app.route('/start_spider', methods=['POST'])
def start_spider():
    try:
        data = request.get_json()
        url = data.get("target_url")
        if not url:
            return jsonify({"error": "No target URL provided"}), 400

        # Start fresh session
        zap.core.new_session(name="new_scan", overwrite=True)

        scan_state["target_url"] = url
        zap.urlopen(url)
        time.sleep(2)  # give ZAP time to load
        spider_id = zap.spider.scan(url)
        scan_state["spider_id"] = spider_id
        return jsonify({"message": "Spider started", "spider_id": spider_id}), 200
    except Exception as e:
        return jsonify({"error": f"Spider start failed: {str(e)}"}), 500


# Spider Progress
@app.route('/spider_progress')
def spider_progress():
    try:
        if scan_state["spider_id"] is None:
            return jsonify({"error": "No spider scan started"}), 400

        status = int(zap.spider.status(scan_state["spider_id"]))
        return jsonify({"progress": status})
    except Exception as e:
        return jsonify({"error": f"Spider progress check failed: {str(e)}"}), 500


# Start Active Scan
@app.route('/start_ascan', methods=['POST'])
def start_ascan():
    try:
        data = request.get_json()
        url = data.get("target_url") or scan_state["target_url"]
        if not url:
            return jsonify({"error": "No target URL provided"}), 400

        zap.urlopen(url)
        ascan_id = zap.ascan.scan(url)
        scan_state["ascan_id"] = ascan_id
        return jsonify({"message": "Active Scan started", "ascan_id": ascan_id}), 200
    except Exception as e:
        return jsonify({"error": f"Active Scan failed: {str(e)}"}), 500


# Active Scan Progress
@app.route('/ascan_progress')
def ascan_progress():
    try:
        if scan_state["ascan_id"] is None:
            return jsonify({"error": "No active scan started"}), 400

        status = int(zap.ascan.status(scan_state["ascan_id"]))
        return jsonify({"progress": status})
    except Exception as e:
        return jsonify({"error": f"Active Scan progress check failed: {str(e)}"}), 500


# Fetch final scan results
@app.route('/scan_results')
def get_results():
    try:
        url = request.args.get("url") or scan_state["target_url"]
        if not url:
            return jsonify({"error": "No target URL provided"}), 400

        # Fetch ALL alerts instead of filtering by baseurl
        alerts = zap.core.alerts()
        results = []
        seen_alerts = set()

        target_host = urlparse(url).hostname

        for alert in alerts:
            alert_url = alert.get("url", "")
            alert_host = urlparse(alert_url).hostname

            # Match hostnames (ignore http/https, with or without www)
            if alert_host and target_host and target_host in alert_host:
                alert_name = alert.get("alert", "Unknown Alert")
                risk = alert.get("risk", "Info")

                if (alert_name, risk) not in seen_alerts:
                    seen_alerts.add((alert_name, risk))
                    results.append({
                        "alert": alert_name,
                        "risk": risk,
                        "url": alert_url
                    })

        return jsonify(results)
    except Exception as e:
        return jsonify({"error": f"Error fetching results: {str(e)}"}), 500


# Health Check
@app.route('/health')
def health():
    return jsonify({"status": "ok"})


if __name__ == '__main__':
    app.run(debug=True)
