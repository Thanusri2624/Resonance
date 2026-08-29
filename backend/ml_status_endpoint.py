
@app.get("/api/ml_status")
async def get_ml_status():
    """Return ML model training status, accuracy metrics, and feature importances."""
    try:
        status = {
            "ready": ml_predictor.is_ready,
            "model_type": "GradientBoostingRegressor",
            "blend": {"ml_weight": 0.70, "rule_weight": 0.30},
            "hazards": {},
        }
        for hazard in ["cyclone", "flood", "landslide", "heatwave"]:
            m  = ml_predictor.metrics.get(hazard, {})
            fi = ml_predictor.feature_importance(hazard)
            status["hazards"][hazard] = {
                "status":       m.get("status", "not_trained"),
                "mae":          m.get("mae"),
                "r2":           m.get("r2"),
                "top_features": dict(list(fi.items())[:5]) if fi else {},
            }
        return status
    except Exception as e:
        return {"ready": False, "error": str(e)}
