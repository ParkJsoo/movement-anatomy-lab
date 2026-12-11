"""Single source of truth for the educational VO2 model."""

from .engine import simulate
from .schema import SimulationRequest

__all__ = ["SimulationRequest", "simulate"]
