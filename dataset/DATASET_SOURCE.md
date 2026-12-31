# Dataset

**Name:** Beijing PM2.5 Data
**File in this folder:** `pollution.csv` (43,824 hourly records, 1 January 2010 to 31 December 2014)
**Original source:** UCI Machine Learning Repository, https://archive.ics.uci.edu/dataset/381/beijing+pm2+5+data
**Mirror used for download:** https://raw.githubusercontent.com/jbrownlee/Datasets/master/pollution.csv

**Columns:** No (row number), year, month, day, hour, pm2.5 (µg/m³), DEWP (dew point, °C), TEMP (temperature, °C),
PRES (pressure, hPa), cbwd (combined wind direction), Iws (cumulated wind speed, m/s), Is (cumulated hours of snow),
Ir (cumulated hours of rain).

**Citation:** X. Liang, T. Zou, B. Guo, S. Li, H. Zhang, S. Zhang, H. Huang and S. X. Chen, "Assessing Beijing's
PM2.5 pollution: severity, weather impact, APEC and winter heating," Proceedings of the Royal Society A,
vol. 471, 20150257, 2015.

## Second dataset: Lahore (case study)

**File in this folder:** `lahore_air_quality_daily.csv` (daily values, 1 August 2022 to 18 February 2026; PM2.5 is available from 4 August 2022)
**Source:** N. Kulkarni, "Air Quality Dataset for Lahore," Kaggle, dataset id `nitirajkulkarni/lahore-pk-1172451`, licence CC0.
**Origin of the values:** Open-Meteo Air Quality service, CAMS global domain. These are modelled estimates, not readings from a monitoring station.
**Columns used:** `date`, `pm2_5` (µg/m³). The file also contains PM10, CO, NO2, SO2, ozone, aerosol optical depth, dust, UV index and AQI values.
