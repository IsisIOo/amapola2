from Backend import app

# Exponer la variable `app` para gunicorn (wsgi:app)
# Uso local opcional: python wsgi.py
if __name__ == "__main__":
    import os
    port = int(os.getenv("PORT", "5000"))
    debug = str(os.getenv("FLASK_DEBUG", "false")).lower() == "true"
    app.run(host="0.0.0.0", port=port, debug=debug)
