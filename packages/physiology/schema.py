"""Versioned, strict input contract. Ranges are software limits, not physiology."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

SCHEMA_VERSION = "1.0"
MODEL_ID = "vo2-lag-v1"
MODEL_VERSION = "1.0.0"
MAX_POINTS = 10_001
TIME_ABS_TOL_S = 1e-9


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False, frozen=True)


Number = Annotated[float, Field(allow_inf_nan=False)]
Identifier = Annotated[str, Field(min_length=1, max_length=64, pattern=r"^[a-zA-Z0-9_-]+$")]


class Units(Contract):
    time: Literal["s"]
    vo2: Literal["L/min"]
    load: Literal["dimensionless"]


class Event(Contract):
    at_s: Annotated[Number, Field(ge=0, le=900)]
    load: Annotated[Number, Field(ge=0, le=1)]


class Scenario(Contract):
    id: Identifier
    baseline_l_min: Annotated[Number, Field(ge=0.1, le=1)]
    amplitude_l_min: Annotated[Number, Field(ge=0, le=4)]
    tau_on_s: Annotated[Number, Field(ge=5, le=180)]
    tau_off_s: Annotated[Number, Field(ge=5, le=240)]
    duration_s: Annotated[Number, Field(ge=30, le=900)]
    sample_interval_s: Annotated[Number, Field(ge=0.1, le=5)]
    events: Annotated[list[Event], Field(min_length=1, max_length=16)]

    @model_validator(mode="after")
    def ordered_events(self):
        if self.events[0].at_s != 0:
            raise ValueError("events[0].at_s must be 0 s")
        if any(a.at_s >= b.at_s for a, b in zip(self.events, self.events[1:])):
            raise ValueError("events[].at_s must be strictly increasing")
        if self.events[-1].at_s > self.duration_s:
            raise ValueError("events[].at_s must not exceed duration_s")
        return self


class SimulationRequest(Contract):
    schema_version: Literal["1.0"]
    model_id: Literal["vo2-lag-v1"]
    request_id: Identifier
    units: Units
    scenarios: Annotated[list[Scenario], Field(min_length=1, max_length=2)]

    @model_validator(mode="after")
    def unique_ids(self):
        if len({scenario.id for scenario in self.scenarios}) != len(self.scenarios):
            raise ValueError("scenarios[].id must be unique")
        return self
