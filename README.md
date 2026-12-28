# HIET Campus Pulse (AWS Free Tier)

Built for the **Techfest, IIT Bombay x AWS ShipIt Challenge** by **Utkarsh Patwa** (`@utkarshx96`), solving three everyday campus workflows for **Hi-Tech Institute of Engineering & Technology (HIET), Ghaziabad**:

1. **Central Library Seat Finder:** Real-time zone filter (`Ground Reading Hall`, `Silent Study Pods`, `Cloud & AI Lab`), power/AC indicators, and one-click seat check-in / release.
2. **Hostel Mess Feedback Hub:** Meal slot review form, 1–5 ratings, condition tags, live breakdown bars, and chronological feedback stream.
3. **Hostel & Campus Wi-Fi Tracker:** Block/floor outage reporting with speed telemetry and incident log.

## AWS Free Tier Architecture

- **Frontend Hosting:** Static edge deployment on **AWS Amplify Hosting** (`amplify.yml`) or **Amazon S3 + CloudFront** (`web/`). Works both connected to the serverless API and seamlessly offline via browser persistence.
- **Serverless API:** **AWS Lambda** (`backend/handler.mjs`, Node.js 20, 128 MB) fronted by **Amazon API Gateway HTTP API** (`template.yaml`).
- **Database:** **Amazon DynamoDB** (`hiet-campus-pulse-state`, Free Tier compatible).

## Run Locally & Test

```bash
npm run check
```
