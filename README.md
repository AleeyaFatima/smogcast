# SmogCast: Forecasting PM2.5 Smog up to 24 Hours Ahead

SmogCast is a machine learning project that predicts the concentration of PM2.5, the fine particles
that make up smog, from 1 to 24 hours ahead. It compares six forecasting approaches on five years of
hourly data, tests what limits day-ahead accuracy, repeats the method on daily data for Lahore, and
ships the result as an interactive web dashboard in which the model runs directly in the browser.

Machine Learning Lab semester project, BS (AI)-5A, SZABIST Islamabad. Instructor: Mr. Qadeer Asghar.

![SmogCast dashboard](assets/dashboard.jpg)

**Live demo:** add your Vercel link here after deploying.

## Why this project

Cities publish the current PM2.5 level, but schools, hospitals and authorities need to know what the
air will be like later today and tomorrow. This project treats that as a time-series regression
problem: given the pollution history and the weather up to the present hour, predict PM2.5 a fixed
number of hours ahead.

## What is in it

- **Notebook** with the full pipeline: cleaning, visualization, feature engineering, a chronological
  train / validation / test split, six models, their evaluation, five extension experiments and a
  Lahore case study. All outputs are saved in the file.
- **Interactive dashboard** with four views: a forecast studio with what-if sliders, 80% ranges and
  a "why this forecast" panel, a model comparison, a data explorer and an explanation of the method.
- **Report** (Word) and the **datasets** (CSV).

## Models

| Model | Type | Input |
|---|---|---|
| Persistence | Naive baseline: the future equals now | Current reading |
| Ridge Regression | Linear model with L2 regularisation | 29 engineered features |
| Random Forest | 300 bagged decision trees | 29 engineered features |
| XGBoost | Gradient-boosted trees with early stopping | 29 engineered features |
| LSTM | Recurrent neural network | Last 24 hours as a sequence |
| Ensemble | Average of XGBoost and the LSTM | Both of the above |

Each model forecasts five horizons: 1, 3, 6, 12 and 24 hours ahead.

## Results

RMSE in µg/m³ on 2014, a year no model saw during training (lower is better):

| Model | 1 h | 3 h | 6 h | 12 h | 24 h |
|---|---|---|---|---|---|
| Persistence | 22.0 | 42.1 | 61.1 | 81.6 | 97.9 |
| Ridge | 21.2 | 39.2 | 54.2 | 69.8 | 82.3 |
| Random Forest | **20.5** | 38.1 | 52.1 | 68.8 | 84.8 |
| XGBoost | 21.3 | 37.9 | 52.4 | 69.8 | 84.3 |
| LSTM | 24.9 | 40.0 | 53.0 | 67.2 | **80.0** |
| Ensemble (XGBoost + LSTM) | 21.7 | **37.9** | **51.6** | **67.2** | 81.0 |

- No single model wins everywhere: Random Forest leads at 1 hour, the ensemble from 3 to 12 hours
  (by under 0.1 at 3 and 12 hours) and the LSTM at 24 hours.
- One hour ahead the best model beats the naive baseline by only 6.8%, because the air barely changes.
- A day ahead the LSTM cuts the naive error by 18% but explains only about 27% of the variance,
  because the models see the current weather and no weather forecast.
- For health warnings ("Unhealthy" air or worse) a day ahead, the models reach an F1 of 0.75 to 0.77
  against 0.69 for the baseline.

## Extension experiments

| Question | Result |
|---|---|
| How much would a weather forecast help? | With the real weather of the target hour as input, the 24-hour RMSE falls from 84.3 to 58.4 (31% lower) and R² rises from 0.20 to 0.61. This is an upper bound, since real forecasts contain errors. |
| Can the model state its uncertainty? | Quantile models give an 80% range. It covers 86% of hours at 1 hour but only 74% at 24 hours, so it is too narrow at long range. |
| Is a dedicated alert classifier better? | No. At 24 hours it scores F1 0.750 against 0.755 for thresholding the forecast. |
| Why did the model predict this? | Each forecast is split into contributions from seven groups of inputs; the dashboard shows them live. |

## Lahore case study

Daily mean PM2.5 for Lahore from August 2022 to February 2026 (1,295 days). These are modelled
estimates from the CAMS global system, not monitor readings, and the file has no weather, so the
hourly Beijing model cannot be applied to it. The same method was repeated at daily scale: predict
tomorrow from the previous days, training on 2022–2024 and testing on 2025 to February 2026.

| Model | RMSE | Skill vs persistence |
|---|---|---|
| Persistence | 22.3 | 0.0% |
| Ridge | 20.5 | 7.9% |
| Random Forest | 21.0 | 5.7% |
| XGBoost | 21.1 | 5.2% |

## How data leakage is avoided

- The split is chronological: train on 2010–2012, validate on 2013, test on 2014.
- Every feature uses only information available at the moment of the forecast.
- Scalers are fitted on the training years only, and the test year is scored once.
- Missing PM2.5 readings are interpolated only for gaps of up to 6 hours, and an interpolated value is
  never used as a target.

## The dashboard

- **Forecast studio:** pick any hour of 2014, see the forecast for the next 24 hours with its 80%
  range, reveal what really happened, or press Play to step through time.
- **Why this forecast:** see which inputs push the forecast up or down.
- **What-if lab:** change wind, temperature, pressure or the current PM2.5 and watch the forecast react.
- **Model arena:** compare all six models by horizon and metric, plus the extension experiments.
- **Data explorer:** seasonality heatmap, air-quality categories, wind effects and the Lahore case study.

The XGBoost models (633 forecast trees plus the range models) are exported to a 1.5 MB JSON file and
evaluated in JavaScript. The browser result was checked against the Python model on 300 forecasts and
agrees to within 0.001 µg/m³; the ranges and explanations match as well. There is no backend.

## Folder structure

| Folder | Contents |
|---|---|
| `notebook/` | `Smog_Forecasting_PM25.ipynb`, `figures/`, `outputs/` |
| `dashboard/` | Static web app: `index.html`, `style.css`, `charts.js`, `model.js`, `app.js` and three JSON files |
| `report/` | Project report (Word) |
| `dataset/` | `pollution.csv` (Beijing), `lahore_air_quality_daily.csv` and their sources |
| `assets/` | Screenshot used in this README |

## Run it

**Notebook**

```
pip install -r requirements.txt
jupyter notebook notebook/Smog_Forecasting_PM25.ipynb
```

The run takes about 5 minutes on a laptop CPU. The last section writes `model.json`, `data.json` and
`results.json` into `notebook/outputs/`; copy them into `dashboard/` to update the dashboard.

**Dashboard**

```
cd dashboard
python -m http.server 8000
```

Then open http://localhost:8000. Opening `index.html` by double-click does not work, because browsers
block a page on disk from loading the JSON files.

## Deploy

The dashboard is a static site, so any static host works.

- **Vercel:** import the repository, set Root Directory to `dashboard` and Framework Preset to `Other`,
  leave the build command empty.
- **Render:** create a Static Site with Publish Directory `dashboard`.
- **Netlify or Cloudflare Pages:** no build command, publish directory `dashboard`.

## Dataset

Beijing PM2.5 Data, UCI Machine Learning Repository: 43,824 hourly records from 2010 to 2014 with
PM2.5 measured at the US Embassy in Beijing and weather from Beijing Capital International Airport.
https://archive.ics.uci.edu/dataset/381/beijing+pm2+5+data

X. Liang et al., "Assessing Beijing's PM2.5 pollution: severity, weather impact, APEC and winter
heating," Proceedings of the Royal Society A, vol. 471, 20150257, 2015.

Lahore: N. Kulkarni, "Air Quality Dataset for Lahore," Kaggle (values from the Open-Meteo Air Quality
service, CAMS global domain; licence CC0).

## Limitations

- The hourly study uses one monitoring station in one city, with data from 2010 to 2014.
- The Lahore data is daily and modelled, not measured.
- The 80% ranges are too narrow at long horizons.
- No weather-forecast inputs, which limits day-ahead accuracy.
- Rare extreme pollution episodes are under-predicted.
- Forecasts are for study purposes and are not health advice.

## Team

| Name | Registration no. |
|---|---|
| Aleeya Fatima | 24108108 |
| Amna Khalid | 24108112 |
| Hadbah Inshal | 24108254 |
| Manaf Yousafzai | 24108122 |
| Abdul Shakoor | 24108102 |
| Taimur Sultan | 24108145 |
