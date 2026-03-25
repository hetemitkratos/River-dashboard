import json
import numpy as np

# Real-world approximate control points for the rivers
# Ganga: Haridwar -> Kanpur -> Varanasi -> Patna -> Farakka
ganga_points = [
    [78.1642, 29.9457], [78.5000, 29.0000], [79.5000, 27.5000], [80.3319, 26.4499], 
    [81.5000, 25.8000], [83.0107, 25.3109], [83.5000, 25.5000], [85.1376, 25.5941], 
    [86.5000, 25.3000], [87.9272, 24.8136]
]

# Yamuna: Yamunotri -> Delhi -> Mathura -> Agra -> Prayagraj
yamuna_points = [
    [78.4354, 31.0140], [77.5000, 30.0000], [77.2280, 28.7041], [77.4000, 28.0000],
    [77.6737, 27.4924], [78.0421, 27.1751], [79.0000, 26.5000], [80.5000, 25.8000],
    [81.8463, 25.4358]
]

# Godavari: Nashik -> Nanded -> Nizamabad -> Rajahmundry -> Bay of Bengal
godavari_points = [
    [73.7900, 20.0063], [75.0000, 19.8000], [77.3000, 19.1500], [78.1000, 18.8000],
    [79.0000, 18.5000], [80.0000, 18.0000], [80.9000, 17.5000], [81.8040, 17.0005],
    [82.2000, 16.5000]
]

def interpolate_points(points, num_points=100):
    points = np.array(points)
    x = points[:, 0]
    y = points[:, 1]
    
    # Calculate cumulative distances
    dists = np.sqrt(np.diff(x)**2 + np.diff(y)**2)
    t = np.insert(np.cumsum(dists), 0, 0)
    
    # Interpolate
    t_new = np.linspace(0, t[-1], num_points)
    x_new = np.interp(t_new, t, x)
    y_new = np.interp(t_new, t, y)
    
    # Add some natural noise to make it look like a river
    noise_x = np.random.normal(0, 0.015, num_points)
    noise_y = np.random.normal(0, 0.015, num_points)
    
    # Keep endpoints anchored
    noise_x[0] = noise_x[-1] = 0
    noise_y[0] = noise_y[-1] = 0
    
    return [[round(x + nx, 4), round(y + ny, 4)] for x, y, nx, ny in zip(x_new, y_new, noise_x, noise_y)]

features = [
    {
        "type": "Feature",
        "properties": {"name": "ganga"},
        "geometry": {
            "type": "LineString",
            "coordinates": interpolate_points(ganga_points, 150)
        }
    },
    {
        "type": "Feature",
        "properties": {"name": "yamuna"},
        "geometry": {
            "type": "LineString",
            "coordinates": interpolate_points(yamuna_points, 120)
        }
    },
    {
        "type": "Feature",
        "properties": {"name": "godavari"},
        "geometry": {
            "type": "LineString",
            "coordinates": interpolate_points(godavari_points, 120)
        }
    }
]

geojson = {
    "type": "FeatureCollection",
    "features": features
}

with open("public/data/rivers.geojson", "w") as f:
    json.dump(geojson, f)

print("Generated rivers.geojson successfully.")
